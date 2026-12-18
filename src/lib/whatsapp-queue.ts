import { query, queryOne } from '@/lib/db';
import { ensureCrmCampaignSchema } from '@/lib/crm-campaign-schema';
import { logCrmActivity } from '@/lib/crm-api-auth';
import { evaluateAudience, EvaluatedRecipient } from '@/lib/whatsapp-audience';

export function resolveVariableData(
  recipient: EvaluatedRecipient,
  mapping: Record<string, string>,
  property?: any
): Record<string, string> {
  const vars: Record<string, string> = {};
  const defaults: Record<string, string> = {
    '1': recipient.name || 'Customer',
    '2': property?.locality || recipient.location || 'Pune',
    '3': property?.title || property?.name || recipient.propertyInterest || 'Curated Property',
    '4': property?.configuration || recipient.bhk || 'Luxury Space',
    '5': property?.priceFormatted || recipient.budget || 'On Request',
    '6': property?.url || 'https://realestate.truedeal.in',
    '7': recipient.assignedTo || 'TrueDeal Advisory Desk'
  };

  const keys = Array.from(new Set([...Object.keys(defaults), ...Object.keys(mapping || {})]));
  for (const k of keys) {
    const cleanKey = k.replace(/[{}]/g, '');
    const sourceField = mapping?.[k] || mapping?.[`{{${cleanKey}}}`];
    if (!sourceField) {
      vars[cleanKey] = defaults[cleanKey] || '';
      continue;
    }

    switch (sourceField) {
      case 'customer_name':
        vars[cleanKey] = recipient.name || 'Customer';
        break;
      case 'location':
        vars[cleanKey] = recipient.location || property?.locality || 'Pune';
        break;
      case 'project_name':
      case 'property_name':
        vars[cleanKey] = property?.title || property?.name || recipient.propertyInterest || 'Curated Property';
        break;
      case 'property_type':
        vars[cleanKey] = property?.configuration || recipient.bhk || 'Commercial / Residential';
        break;
      case 'property_price':
        vars[cleanKey] = property?.priceFormatted || recipient.budget || 'On Request';
        break;
      case 'property_url':
        vars[cleanKey] = property?.url || 'https://realestate.truedeal.in';
        break;
      case 'assigned_employee':
        vars[cleanKey] = recipient.assignedTo || 'TrueDeal Advisory Desk';
        break;
      default:
        vars[cleanKey] = String(sourceField);
    }
  }
  return vars;
}

export async function enqueueCampaignJobs(campaignId: number): Promise<{
  campaign: any;
  queuedCount: number;
  skippedCount: number;
}> {
  await ensureCrmCampaignSchema();

  const campaign = await queryOne<any>(`SELECT * FROM whatsapp_campaigns WHERE id = $1;`, [campaignId]);
  if (!campaign) throw new Error('Campaign not found');

  // Validate template is approved
  let tplRow: any = null;
  if (campaign.template_id) {
    tplRow = await queryOne<any>(`SELECT * FROM whatsapp_templates WHERE id = $1;`, [campaign.template_id]);
    if (!tplRow) throw new Error('Selected WhatsApp template not found');
    if (String(tplRow.status || '').toUpperCase() !== 'APPROVED') {
      throw new Error(`Template "${tplRow.name}" is ${tplRow.status}. Only APPROVED templates can be sent.`);
    }
  }

  let propertyCtx: any = null;
  if (campaign.property_id) {
    const prop = await queryOne<any>(
      `SELECT id, title, slug, price, address, configuration FROM "Property" WHERE id = $1;`,
      [campaign.property_id]
    );
    if (prop) {
      propertyCtx = {
        ...prop,
        url: `https://realestate.truedeal.in/properties/${prop.slug || prop.id}`
      };
    }
  }

  const evaluation = await evaluateAudience(campaign.audience_filters || {});
  const mapping = (campaign.variable_mapping || {}) as Record<string, string>;

  let queuedCount = 0;
  let skippedCount = evaluation.excludedCount;

  // Insert excluded recipients for audit visibility
  for (const ex of evaluation.excluded) {
    const exLeadId = ex.leadId && Number(ex.leadId) > 0 ? Number(ex.leadId) : null;
    await query(
      `INSERT INTO whatsapp_campaign_recipients (
        campaign_id, lead_id, contact_name, whatsapp_number, status, exclusion_reason
      )
      VALUES ($1, $2, $3, $4, 'Skipped', $5)
      ON CONFLICT (campaign_id, whatsapp_number) DO NOTHING;`,
      [campaignId, exLeadId, ex.name, ex.normalizedPhone || ex.phone || `invalid-${ex.contactId || exLeadId || 'unknown'}`, ex.exclusionReason || 'Excluded']
    );
  }

  const rawJobMediaUrl =
    campaign.media_url ||
    (tplRow && ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(String(tplRow.header_type || '').toUpperCase())
      ? tplRow.header_content
      : null);
  const effectiveMediaUrl =
    rawJobMediaUrl && String(rawJobMediaUrl).startsWith('/')
      ? `https://realestate.truedeal.in${rawJobMediaUrl}`
      : rawJobMediaUrl || null;
  const effectiveMediaType =
    campaign.media_type ||
    (tplRow && ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(String(tplRow.header_type || '').toUpperCase())
      ? String(tplRow.header_type).toUpperCase()
      : null);

  // Insert eligible recipients + pending queue jobs
  for (const rec of evaluation.eligible) {
    const recLeadId = rec.leadId && Number(rec.leadId) > 0 ? Number(rec.leadId) : null;
    const varData = resolveVariableData(rec, mapping, propertyCtx);
    const insertedRec = await queryOne<any>(
      `INSERT INTO whatsapp_campaign_recipients (
        campaign_id, lead_id, contact_name, whatsapp_number, status, variable_data
      )
      VALUES ($1, $2, $3, $4, 'Pending', $5)
      ON CONFLICT (campaign_id, whatsapp_number) DO NOTHING
      RETURNING id;`,
      [campaignId, recLeadId, rec.name, rec.normalizedPhone, JSON.stringify(varData)]
    );

    if (insertedRec?.id) {
      await query(
        `INSERT INTO whatsapp_message_jobs (
          campaign_id, recipient_id, lead_id, whatsapp_number,
          template_id, template_name, variable_data, media_type, media_url,
          status, scheduled_at, next_attempt_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Pending', COALESCE($10, NOW()), COALESCE($10, NOW()));`,
        [
          campaignId,
          insertedRec.id,
          recLeadId,
          rec.normalizedPhone,
          campaign.template_id || null,
          campaign.template_name || null,
          JSON.stringify(varData),
          effectiveMediaType,
          effectiveMediaUrl,
          campaign.scheduled_at || null
        ]
      );
      queuedCount++;
    } else {
      skippedCount++;
    }
  }

  const nextStatus = campaign.schedule_mode === 'schedule' && campaign.scheduled_at ? 'Scheduled' : 'Active';
  const updatedCampaign = await queryOne<any>(
    `UPDATE whatsapp_campaigns
     SET status = $1::varchar,
         total_recipients = $2,
         eligible_recipients = $3,
         excluded_recipients = $4,
         started_at = CASE WHEN $1::text = 'Active' THEN COALESCE(started_at, NOW()) ELSE started_at END,
         updated_at = NOW()
     WHERE id = $5
     RETURNING *;`,
    [nextStatus, evaluation.totalMatched, queuedCount, skippedCount, campaignId]
  );

  await logCrmActivity({
    entityType: 'campaign',
    entityId: campaignId,
    campaignId,
    action: 'campaign_started',
    details: { queuedCount, skippedCount, status: nextStatus }
  });

  // Trigger WF-19 orchestrator on n8n if configured
  const n8nOrchestratorUrl = (process.env.N8N_CAMPAIGN_ORCHESTRATOR_URL || '').trim();
  if (n8nOrchestratorUrl && nextStatus === 'Active') {
    const n8nApiKey = (
      process.env.N8N_CRM_API_KEY ||
      process.env.WHATSAPP_CRM_API_KEY ||
      process.env.CRM_WEBHOOK_API_KEY ||
      ''
    ).trim();
    fetch(n8nOrchestratorUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': n8nApiKey
      },
      body: JSON.stringify({ campaignId, code: campaign.code, queuedCount })
    }).catch((err) => console.warn('WF-19 trigger notice:', err?.message));
  }

  return { campaign: updatedCampaign, queuedCount, skippedCount };
}

/**
 * Processes up to `batchSize` pending jobs for a campaign (used by WF-20 or controlled batch runner).
 */
export async function processCampaignBatch(campaignId: number, batchSize = 20): Promise<{
  processed: number;
  sent: number;
  failed: number;
  remaining: number;
}> {
  await ensureCrmCampaignSchema();

  const campaign = await queryOne<any>(`SELECT * FROM whatsapp_campaigns WHERE id = $1;`, [campaignId]);
  if (!campaign) throw new Error('Campaign not found');

  if (['Paused', 'Cancelled'].includes(campaign.status)) {
    return { processed: 0, sent: 0, failed: 0, remaining: 0 };
  }

  const jobs = await query<any>(
    `SELECT * FROM whatsapp_message_jobs
     WHERE campaign_id = $1
       AND status IN ('Pending', 'Failed')
       AND is_permanent_error = FALSE
       AND retry_count < max_retries
       AND next_attempt_at <= NOW()
     ORDER BY id ASC
     LIMIT $2;`,
    [campaignId, Math.max(1, Math.min(batchSize, 50))]
  );

  const wabaUrl = (process.env.WHATSAPP_CRM_API_URL || process.env.N8N_CRM_BASE_URL || '').replace(/\/+$/, '');
  const wabaKey = (process.env.WHATSAPP_CRM_API_KEY || process.env.N8N_CRM_API_KEY || '').trim();

  let sent = 0;
  let failed = 0;

  for (const job of jobs) {
    // Re-check pause/cancel mid-batch
    const liveCamp = await queryOne<any>(`SELECT status FROM whatsapp_campaigns WHERE id = $1;`, [campaignId]);
    if (liveCamp && ['Paused', 'Cancelled'].includes(liveCamp.status)) break;

    await query(`UPDATE whatsapp_message_jobs SET status = 'Processing', updated_at = NOW() WHERE id = $1;`, [job.id]);

    try {
      if (!wabaUrl || !wabaKey) {
        throw new Error('Provider bridge (WHATSAPP_CRM_API_URL / WHATSAPP_CRM_API_KEY) not configured');
      }

      const sendRes = await fetch(`${wabaUrl}/crm/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': wabaKey },
        body: JSON.stringify({
          phone: job.whatsapp_number,
          to: job.whatsapp_number,
          templateName: job.template_name,
          variables: job.variable_data,
          campaignId,
          jobId: job.id
        })
      });

      const sendJson = await sendRes.json().catch(() => ({}));
      if (!sendRes.ok) {
        const isPermanent = sendRes.status === 400 || sendRes.status === 404;
        const msg = sendJson?.error || sendJson?.message || `HTTP ${sendRes.status}`;
        const err = new Error(msg) as Error & { isPermanent?: boolean };
        err.isPermanent = isPermanent;
        throw err;
      }

      const providerMsgId =
        sendJson?.messageId || sendJson?.wa_message_id || `wamid_camp_${campaignId}_job_${job.id}_${Date.now()}`;

      await query(
        `UPDATE whatsapp_message_jobs
         SET status = 'Submitted', provider_message_id = $1, sent_at = NOW(), updated_at = NOW()
         WHERE id = $2;`,
        [providerMsgId, job.id]
      );
      await query(
        `UPDATE whatsapp_campaign_recipients
         SET status = 'Sent', provider_message_id = $1, sent_at = NOW(), updated_at = NOW()
         WHERE id = $2;`,
        [providerMsgId, job.recipient_id]
      );
      await query(
        `UPDATE whatsapp_campaigns SET sent_count = sent_count + 1, updated_at = NOW() WHERE id = $1;`,
        [campaignId]
      );
      sent++;
    } catch (err: any) {
      const isPerm = Boolean(err?.isPermanent);
      const nextRetry = Number(job.retry_count || 0) + 1;
      const backoffMinutes = Math.pow(2, nextRetry) * 2;
      await query(
        `UPDATE whatsapp_message_jobs
         SET status = 'Failed',
             retry_count = $1,
             is_permanent_error = $2,
             error_details = $3,
             next_attempt_at = NOW() + ($4 || ' minutes')::interval,
             updated_at = NOW()
         WHERE id = $5;`,
        [nextRetry, isPerm, err?.message || 'Send error', String(backoffMinutes), job.id]
      );
      await query(
        `UPDATE whatsapp_campaign_recipients
         SET status = 'Failed', error_details = $1, updated_at = NOW()
         WHERE id = $2;`,
        [err?.message || 'Send error', job.recipient_id]
      );
      await query(
        `UPDATE whatsapp_campaigns SET failed_count = failed_count + 1, updated_at = NOW() WHERE id = $1;`,
        [campaignId]
      );
      failed++;
    }
  }

  const remRow = await queryOne<any>(
    `SELECT COUNT(*)::int AS cnt FROM whatsapp_message_jobs
     WHERE campaign_id = $1 AND status IN ('Pending', 'Processing');`,
    [campaignId]
  );
  const remaining = remRow?.cnt ?? 0;

  if (remaining === 0) {
    await query(
      `UPDATE whatsapp_campaigns SET status = 'Completed', completed_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND status = 'Active';`,
      [campaignId]
    );
  }

  return { processed: jobs.length, sent, failed, remaining };
}
