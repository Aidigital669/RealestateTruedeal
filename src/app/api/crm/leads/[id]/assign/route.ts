import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { isAuthorizedCrmRequest, logCrmActivity } from '@/lib/crm-api-auth';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    await ensureCrmCampaignSchema();

    const { id } = await params;
    const leadId = parseInt(id.replace(/[^0-9]/g, ''), 10);
    if (!Number.isFinite(leadId)) {
      return NextResponse.json({ success: false, error: 'Invalid lead ID' }, { status: 400 });
    }

    const lead = await queryOne<any>(`SELECT * FROM crm_leads WHERE id = $1;`, [leadId]);
    if (!lead) {
      return NextResponse.json({ success: false, error: 'Lead not found' }, { status: 404 });
    }

    let chosenEmployee: any = null;
    let ruleUsed = body.rule || 'manual_override';
    let reason = body.reason || 'Manual manager assignment';

    if (body.employeeId || body.employeeName) {
      if (body.employeeId) {
        chosenEmployee = await queryOne<any>(`SELECT * FROM crm_employees WHERE id = $1;`, [Number(body.employeeId)]);
      }
      if (!chosenEmployee && body.employeeName) {
        chosenEmployee = { id: null, name: String(body.employeeName).trim() };
      }
    } else {
      // Automatic Lead Distribution: Active employees ordered by lowest active workload (round-robin + workload balancing)
      const employees = await query<any>(
        `SELECT * FROM crm_employees WHERE LOWER(COALESCE(status, 'active')) = 'active' ORDER BY active_leads_count ASC, id ASC;`
      );
      if (employees.length > 0) {
        // Priority / location match if role or name hints specialization, else lowest workload round-robin
        const locLower = String(lead.location || '').toLowerCase();
        const specialized = employees.find(
          (e: any) =>
            (locLower && String(e.role || '').toLowerCase().includes(locLower)) ||
            (String(lead.bhk || '').toLowerCase().includes('commercial') && String(e.role || '').toLowerCase().includes('commercial'))
        );
        chosenEmployee = specialized || employees[0];
        ruleUsed = specialized ? 'specialization_match' : 'round_robin_workload';
        reason = specialized
          ? `Matched specialization for ${lead.location || lead.bhk}`
          : `Auto-assigned to lowest active workload (${chosenEmployee.active_leads_count || 0} leads)`;
      } else {
        chosenEmployee = { id: null, name: 'Jennifer Desai' };
        ruleUsed = 'fallback_assignment';
        reason = 'Fallback advisor assignment (no active rows in crm_employees)';
      }
    }

    if (!chosenEmployee?.name) {
      return NextResponse.json({ success: false, error: 'No eligible employee found' }, { status: 400 });
    }

    await query(
      `UPDATE crm_leads SET assigned_to = $1, updated_at = NOW() WHERE id = $2;`,
      [chosenEmployee.name, leadId]
    );

    if (chosenEmployee.id) {
      await query(
        `UPDATE crm_employees SET active_leads_count = COALESCE(active_leads_count, 0) + 1 WHERE id = $1;`,
        [chosenEmployee.id]
      );
    }

    const assignment = await queryOne<any>(
      `INSERT INTO crm_lead_assignments (
        lead_id, employee_id, employee_name, previous_employee_name, assignment_rule, reason, notified, assigned_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7)
      RETURNING *;`,
      [
        leadId,
        chosenEmployee.id || null,
        chosenEmployee.name,
        lead.assigned_to || 'Unassigned',
        ruleUsed,
        reason,
        body.assignedBy || 'CRM Automation'
      ]
    );

    // Create initial follow-up task automatically if none exists
    const existingFollowup = await queryOne<any>(
      `SELECT id FROM crm_followups WHERE lead_id = $1 AND status = 'Pending' LIMIT 1;`,
      [leadId]
    );
    if (!existingFollowup) {
      await query(
        `INSERT INTO crm_followups (
          lead_id, customer_name, customer_phone, employee_id, employee_name,
          followup_type, due_date, due_time, notes, status
        )
        VALUES ($1, $2, $3, $4, $5, 'Call', CURRENT_DATE, '11:30', $6, 'Pending');`,
        [
          leadId,
          lead.name,
          lead.phone,
          chosenEmployee.id || null,
          chosenEmployee.name,
          `Initial qualification call (${ruleUsed})`
        ]
      );
    }

    await logCrmActivity({
      entityType: 'lead',
      entityId: leadId,
      leadId,
      action: 'lead_assigned',
      actor: body.assignedBy || 'CRM Automation',
      details: { employeeName: chosenEmployee.name, ruleUsed, reason }
    });

    return NextResponse.json({ success: true, assignment, assignedTo: chosenEmployee.name });
  } catch (error: any) {
    console.error('POST /api/crm/leads/[id]/assign error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to assign lead' }, { status: 500 });
  }
}
