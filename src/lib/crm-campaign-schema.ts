import { query } from '@/lib/db';

const globalForSchema = globalThis as unknown as {
  crmCampaignSchemaReady?: Promise<void>;
};

export async function ensureCrmCampaignSchema(): Promise<void> {
  if (!globalForSchema.crmCampaignSchemaReady) {
    globalForSchema.crmCampaignSchemaReady = runSchemaMigration().catch((err) => {
      globalForSchema.crmCampaignSchemaReady = undefined;
      throw err;
    });
  }
  return globalForSchema.crmCampaignSchemaReady;
}

async function runSchemaMigration(): Promise<void> {
  // 1. whatsapp_templates
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_templates (
      id SERIAL PRIMARY KEY,
      provider_template_id VARCHAR(120) UNIQUE,
      name VARCHAR(150) NOT NULL,
      category VARCHAR(60) NOT NULL DEFAULT 'MARKETING',
      language VARCHAR(20) NOT NULL DEFAULT 'en',
      status VARCHAR(40) NOT NULL DEFAULT 'APPROVED',
      header_type VARCHAR(30) DEFAULT 'NONE',
      header_text TEXT,
      body_text TEXT NOT NULL,
      footer_text TEXT,
      buttons JSONB DEFAULT '[]'::jsonb,
      variables JSONB DEFAULT '[]'::jsonb,
      default_mapping JSONB DEFAULT '{}'::jsonb,
      provider VARCHAR(40) NOT NULL DEFAULT 'meta_cloud',
      last_synced_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 2. whatsapp_audience_segments
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_audience_segments (
      id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      description TEXT,
      filter_logic VARCHAR(10) NOT NULL DEFAULT 'AND',
      filters JSONB NOT NULL DEFAULT '{}'::jsonb,
      exclude_rules JSONB NOT NULL DEFAULT '{"invalid":true,"duplicate":true,"optedOut":true,"noConsent":true,"suppressed":true}'::jsonb,
      estimated_count INTEGER DEFAULT 0,
      created_by VARCHAR(120),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 3. whatsapp_campaigns
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_campaigns (
      id SERIAL PRIMARY KEY,
      code VARCHAR(40) UNIQUE NOT NULL,
      name VARCHAR(180) NOT NULL,
      description TEXT,
      campaign_type VARCHAR(80) NOT NULL DEFAULT 'Property Promotion',
      sending_account VARCHAR(60) DEFAULT '+91 93730 20701',
      created_by VARCHAR(120) DEFAULT 'Admin',
      template_id INTEGER REFERENCES whatsapp_templates(id) ON DELETE SET NULL,
      template_name VARCHAR(150),
      segment_id INTEGER REFERENCES whatsapp_audience_segments(id) ON DELETE SET NULL,
      audience_filters JSONB DEFAULT '{}'::jsonb,
      variable_mapping JSONB DEFAULT '{}'::jsonb,
      property_id INTEGER,
      project_id INTEGER,
      status VARCHAR(30) NOT NULL DEFAULT 'Draft',
      schedule_mode VARCHAR(20) NOT NULL DEFAULT 'now',
      scheduled_at TIMESTAMPTZ,
      timezone VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
      daily_window_start VARCHAR(10) DEFAULT '09:00',
      daily_window_end VARCHAR(10) DEFAULT '20:00',
      total_recipients INTEGER NOT NULL DEFAULT 0,
      eligible_recipients INTEGER NOT NULL DEFAULT 0,
      excluded_recipients INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 0,
      delivered_count INTEGER NOT NULL DEFAULT 0,
      read_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      replied_count INTEGER NOT NULL DEFAULT 0,
      leads_generated INTEGER NOT NULL DEFAULT 0,
      site_visits_generated INTEGER NOT NULL DEFAULT 0,
      deals_converted INTEGER NOT NULL DEFAULT 0,
      started_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 4. whatsapp_campaign_recipients
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_campaign_recipients (
      id SERIAL PRIMARY KEY,
      campaign_id INTEGER NOT NULL REFERENCES whatsapp_campaigns(id) ON DELETE CASCADE,
      lead_id INTEGER REFERENCES crm_leads(id) ON DELETE SET NULL,
      contact_name VARCHAR(160),
      whatsapp_number VARCHAR(30) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'Pending',
      provider_message_id VARCHAR(180) UNIQUE,
      variable_data JSONB DEFAULT '{}'::jsonb,
      exclusion_reason VARCHAR(120),
      error_details TEXT,
      replied BOOLEAN NOT NULL DEFAULT FALSE,
      replied_at TIMESTAMPTZ,
      sent_at TIMESTAMPTZ,
      delivered_at TIMESTAMPTZ,
      read_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (campaign_id, whatsapp_number)
    );
  `);

  // 5. whatsapp_message_jobs (Phase 4 reliable queue)
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_message_jobs (
      id SERIAL PRIMARY KEY,
      campaign_id INTEGER NOT NULL REFERENCES whatsapp_campaigns(id) ON DELETE CASCADE,
      recipient_id INTEGER REFERENCES whatsapp_campaign_recipients(id) ON DELETE CASCADE,
      lead_id INTEGER REFERENCES crm_leads(id) ON DELETE SET NULL,
      whatsapp_number VARCHAR(30) NOT NULL,
      template_id INTEGER REFERENCES whatsapp_templates(id) ON DELETE SET NULL,
      template_name VARCHAR(150),
      variable_data JSONB DEFAULT '{}'::jsonb,
      status VARCHAR(30) NOT NULL DEFAULT 'Pending',
      retry_count INTEGER NOT NULL DEFAULT 0,
      max_retries INTEGER NOT NULL DEFAULT 3,
      is_permanent_error BOOLEAN NOT NULL DEFAULT FALSE,
      provider_message_id VARCHAR(180) UNIQUE,
      error_details TEXT,
      scheduled_at TIMESTAMPTZ DEFAULT NOW(),
      next_attempt_at TIMESTAMPTZ DEFAULT NOW(),
      sent_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 6. whatsapp_messages (Shared Inbox + two-way sync)
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER REFERENCES crm_leads(id) ON DELETE SET NULL,
      campaign_id INTEGER REFERENCES whatsapp_campaigns(id) ON DELETE SET NULL,
      phone VARCHAR(30) NOT NULL,
      direction VARCHAR(20) NOT NULL DEFAULT 'inbound',
      message_type VARCHAR(30) NOT NULL DEFAULT 'text',
      body TEXT NOT NULL,
      template_name VARCHAR(150),
      provider_message_id VARCHAR(180) UNIQUE,
      status VARCHAR(30) DEFAULT 'received',
      assigned_employee_id INTEGER REFERENCES crm_employees(id) ON DELETE SET NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
      metadata JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 7. whatsapp_message_events (Webhook deduplication by event_id)
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_message_events (
      id SERIAL PRIMARY KEY,
      event_id VARCHAR(180) UNIQUE NOT NULL,
      provider_message_id VARCHAR(180),
      campaign_id INTEGER REFERENCES whatsapp_campaigns(id) ON DELETE SET NULL,
      event_type VARCHAR(50) NOT NULL,
      status VARCHAR(40),
      payload JSONB DEFAULT '{}'::jsonb,
      processed_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 8. whatsapp_contact_preferences (Marketing & service consent)
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_contact_preferences (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER REFERENCES crm_leads(id) ON DELETE SET NULL,
      phone VARCHAR(30) UNIQUE NOT NULL,
      marketing_opt_in BOOLEAN NOT NULL DEFAULT TRUE,
      service_opt_in BOOLEAN NOT NULL DEFAULT TRUE,
      opted_out BOOLEAN NOT NULL DEFAULT FALSE,
      opt_out_reason VARCHAR(150),
      consent_source VARCHAR(100) DEFAULT 'CRM Lead Capture',
      last_outbound_marketing_at TIMESTAMPTZ,
      daily_message_count INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 9. whatsapp_suppression_list
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_suppression_list (
      id SERIAL PRIMARY KEY,
      phone VARCHAR(30) UNIQUE NOT NULL,
      reason VARCHAR(120) NOT NULL,
      source VARCHAR(80) DEFAULT 'whatsapp_stop',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 10. crm_followups
  await query(`
    CREATE TABLE IF NOT EXISTS crm_followups (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER REFERENCES crm_leads(id) ON DELETE CASCADE,
      customer_name VARCHAR(160),
      customer_phone VARCHAR(30),
      employee_id INTEGER REFERENCES crm_employees(id) ON DELETE SET NULL,
      employee_name VARCHAR(120),
      followup_type VARCHAR(40) NOT NULL DEFAULT 'Call',
      due_date DATE NOT NULL,
      due_time VARCHAR(20) DEFAULT '11:00',
      notes TEXT,
      status VARCHAR(30) NOT NULL DEFAULT 'Pending',
      reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
      manager_notified BOOLEAN NOT NULL DEFAULT FALSE,
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 11. crm_lead_assignments
  await query(`
    CREATE TABLE IF NOT EXISTS crm_lead_assignments (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER NOT NULL REFERENCES crm_leads(id) ON DELETE CASCADE,
      employee_id INTEGER REFERENCES crm_employees(id) ON DELETE SET NULL,
      employee_name VARCHAR(120) NOT NULL,
      previous_employee_name VARCHAR(120),
      assignment_rule VARCHAR(60) NOT NULL DEFAULT 'round_robin',
      reason TEXT,
      notified BOOLEAN NOT NULL DEFAULT FALSE,
      assigned_by VARCHAR(120) DEFAULT 'System',
      assigned_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 12. crm_activity_logs
  await query(`
    CREATE TABLE IF NOT EXISTS crm_activity_logs (
      id SERIAL PRIMARY KEY,
      entity_type VARCHAR(50) NOT NULL,
      entity_id VARCHAR(80),
      lead_id INTEGER REFERENCES crm_leads(id) ON DELETE SET NULL,
      campaign_id INTEGER REFERENCES whatsapp_campaigns(id) ON DELETE SET NULL,
      action VARCHAR(80) NOT NULL,
      actor VARCHAR(120) DEFAULT 'System',
      details JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // Indexes for fast inbox, queue, and attribution queries
  await query(`CREATE INDEX IF NOT EXISTS idx_wa_campaigns_status ON whatsapp_campaigns(status, scheduled_at);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_wa_recipients_campaign ON whatsapp_campaign_recipients(campaign_id, status);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_wa_jobs_queue ON whatsapp_message_jobs(status, next_attempt_at, campaign_id);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_wa_messages_phone ON whatsapp_messages(phone, created_at DESC);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_wa_messages_lead ON whatsapp_messages(lead_id, created_at DESC);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_crm_followups_due ON crm_followups(status, due_date);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_crm_assignments_lead ON crm_lead_assignments(lead_id, assigned_at DESC);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_crm_activity_entity ON crm_activity_logs(entity_type, entity_id, created_at DESC);`);

  // Extend whatsapp_templates for Meta Cloud API sync
  await query(`ALTER TABLE whatsapp_templates ADD COLUMN IF NOT EXISTS quality_score VARCHAR(40);`);
  await query(`ALTER TABLE whatsapp_templates ADD COLUMN IF NOT EXISTS rejection_reason TEXT;`);
  await query(`ALTER TABLE whatsapp_templates ADD COLUMN IF NOT EXISTS components JSONB DEFAULT '[]'::jsonb;`);
  await query(`ALTER TABLE whatsapp_templates ADD COLUMN IF NOT EXISTS is_draft BOOLEAN DEFAULT FALSE;`);

  // Extend whatsapp_campaigns & whatsapp_message_jobs for Photo / Video media headers & Interakt-style settings
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS media_type VARCHAR(20);`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS media_url TEXT;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS campaign_mode VARCHAR(30) DEFAULT 'One-Time';`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS retry_enabled BOOLEAN DEFAULT TRUE;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS max_retries INTEGER DEFAULT 2;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS retry_interval_minutes INTEGER DEFAULT 15;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS reply_handling VARCHAR(60) DEFAULT 'assign_to_owner';`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS opt_out_enabled BOOLEAN DEFAULT TRUE;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS cta_tracking BOOLEAN DEFAULT TRUE;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS utm_params JSONB DEFAULT '{}'::jsonb;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS conversion_tracking BOOLEAN DEFAULT TRUE;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS internal_notes TEXT;`);
  await query(`ALTER TABLE whatsapp_campaigns ADD COLUMN IF NOT EXISTS clicked_count INTEGER DEFAULT 0;`);
  await query(`ALTER TABLE whatsapp_campaign_recipients ADD COLUMN IF NOT EXISTS clicked BOOLEAN DEFAULT FALSE;`);
  await query(`ALTER TABLE whatsapp_campaign_recipients ADD COLUMN IF NOT EXISTS clicked_at TIMESTAMPTZ;`);
  await query(`ALTER TABLE whatsapp_message_jobs ADD COLUMN IF NOT EXISTS media_type VARCHAR(20);`);
  await query(`ALTER TABLE whatsapp_message_jobs ADD COLUMN IF NOT EXISTS media_url TEXT;`);

  // 18. whatsapp_automations (Event-triggered WhatsApp campaigns)
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_automations (
      id SERIAL PRIMARY KEY,
      name VARCHAR(160) NOT NULL,
      trigger_event VARCHAR(80) NOT NULL,
      conditions JSONB DEFAULT '{}'::jsonb,
      template_id INTEGER REFERENCES whatsapp_templates(id) ON DELETE SET NULL,
      template_name VARCHAR(140),
      recipient_type VARCHAR(60) DEFAULT 'lead_contact',
      delay_minutes INTEGER DEFAULT 0,
      status VARCHAR(30) DEFAULT 'Paused',
      execution_count INTEGER DEFAULT 0,
      last_run_at TIMESTAMPTZ,
      last_error TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 19. whatsapp_campaign_settings (Non-secret platform preferences)
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_campaign_settings (
      id INTEGER PRIMARY KEY DEFAULT 1,
      default_country_code VARCHAR(10) DEFAULT '+91',
      timezone VARCHAR(60) DEFAULT 'Asia/Kolkata',
      default_retry_enabled BOOLEAN DEFAULT TRUE,
      default_max_retries INTEGER DEFAULT 2,
      default_retry_interval_minutes INTEGER DEFAULT 15,
      permissions JSONB DEFAULT '{"allowBulkSend":true,"requireApproval":true}'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await query(`INSERT INTO whatsapp_campaign_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;`);

  // 13. whatsapp_contacts (Central Contact Management source of truth)
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_contacts (
      id SERIAL PRIMARY KEY,
      lead_id INTEGER REFERENCES crm_leads(id) ON DELETE SET NULL,
      full_name VARCHAR(160) NOT NULL,
      whatsapp_number VARCHAR(30) UNIQUE NOT NULL,
      email VARCHAR(180),
      city VARCHAR(100),
      locality VARCHAR(140),
      property_type VARCHAR(100),
      property_purpose VARCHAR(80),
      transaction_type VARCHAR(60),
      budget_min NUMERIC,
      budget_max NUMERIC,
      project_interest VARCHAR(180),
      lead_source VARCHAR(100) DEFAULT 'Manual Entry',
      lead_status VARCHAR(60) DEFAULT 'New',
      assigned_employee VARCHAR(120) DEFAULT 'Unassigned',
      notes TEXT,
      marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
      consent_source VARCHAR(120),
      consent_date TIMESTAMPTZ,
      opted_out BOOLEAN NOT NULL DEFAULT FALSE,
      is_suppressed BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 14. whatsapp_contact_tags
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_contact_tags (
      id SERIAL PRIMARY KEY,
      contact_id INTEGER NOT NULL REFERENCES whatsapp_contacts(id) ON DELETE CASCADE,
      tag VARCHAR(80) NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (contact_id, tag)
    );
  `);

  // 15. whatsapp_contact_consents (Auditable consent & opt-out ledger)
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_contact_consents (
      id SERIAL PRIMARY KEY,
      contact_id INTEGER NOT NULL REFERENCES whatsapp_contacts(id) ON DELETE CASCADE,
      whatsapp_number VARCHAR(30) NOT NULL,
      consent_type VARCHAR(40) NOT NULL DEFAULT 'marketing',
      consent_given BOOLEAN NOT NULL DEFAULT FALSE,
      opted_out BOOLEAN NOT NULL DEFAULT FALSE,
      consent_source VARCHAR(120),
      consent_date TIMESTAMPTZ DEFAULT NOW(),
      evidence JSONB DEFAULT '{}'::jsonb,
      recorded_by VARCHAR(120) DEFAULT 'System',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 16. whatsapp_contact_imports
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_contact_imports (
      id SERIAL PRIMARY KEY,
      batch_code VARCHAR(50) UNIQUE NOT NULL,
      file_name VARCHAR(255) NOT NULL,
      file_type VARCHAR(20) NOT NULL,
      file_size_bytes INTEGER DEFAULT 0,
      total_rows INTEGER NOT NULL DEFAULT 0,
      valid_rows INTEGER NOT NULL DEFAULT 0,
      new_contacts INTEGER NOT NULL DEFAULT 0,
      updated_contacts INTEGER NOT NULL DEFAULT 0,
      invalid_rows INTEGER NOT NULL DEFAULT 0,
      duplicate_rows INTEGER NOT NULL DEFAULT 0,
      missing_mandatory_rows INTEGER NOT NULL DEFAULT 0,
      no_consent_rows INTEGER NOT NULL DEFAULT 0,
      imported_by VARCHAR(120) DEFAULT 'CRM Admin',
      status VARCHAR(30) NOT NULL DEFAULT 'Completed',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 17. whatsapp_contact_import_rows
  await query(`
    CREATE TABLE IF NOT EXISTS whatsapp_contact_import_rows (
      id SERIAL PRIMARY KEY,
      import_id INTEGER NOT NULL REFERENCES whatsapp_contact_imports(id) ON DELETE CASCADE,
      row_number INTEGER NOT NULL,
      raw_data JSONB DEFAULT '{}'::jsonb,
      normalized_phone VARCHAR(30),
      action VARCHAR(30) NOT NULL,
      error_message TEXT,
      contact_id INTEGER REFERENCES whatsapp_contacts(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await query(`CREATE INDEX IF NOT EXISTS idx_wa_contacts_phone ON whatsapp_contacts(whatsapp_number);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_wa_contacts_city ON whatsapp_contacts(city, locality);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_wa_contacts_consent ON whatsapp_contacts(marketing_consent, opted_out, is_suppressed);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_wa_contact_tags_tag ON whatsapp_contact_tags(tag);`);

  // Seed 4 sample real estate templates as editable DRAFT templates (never auto-approved)
  const sampleDrafts = [
    {
      id: 'draft_sample_new_project_launch',
      name: 'truedeal_new_project_launch',
      category: 'MARKETING',
      body: 'Hello {{1}},\n\nWe have an exciting new residential project in {{2}}.\n\nProject: {{3}}\nStarting Price: {{4}}\n\nWould you like to receive more details?',
      vars: ['{{1}}', '{{2}}', '{{3}}', '{{4}}']
    },
    {
      id: 'draft_sample_property_recommendation',
      name: 'truedeal_property_recommendation',
      category: 'MARKETING',
      body: 'Hello {{1}},\n\nWe found a property matching your requirements.\n\nLocation: {{2}}\nProperty Type: {{3}}\nBudget: {{4}}\n\nWould you like to schedule a site visit?',
      vars: ['{{1}}', '{{2}}', '{{3}}', '{{4}}']
    },
    {
      id: 'draft_sample_site_visit_confirmation',
      name: 'truedeal_site_visit_confirmation',
      category: 'UTILITY',
      body: 'Hello {{1}},\n\nYour site visit for {{2}} has been scheduled.\n\nDate: {{3}}\nTime: {{4}}\n\nOur team will assist you.',
      vars: ['{{1}}', '{{2}}', '{{3}}', '{{4}}']
    },
    {
      id: 'draft_sample_commercial_promotion',
      name: 'truedeal_commercial_property_promotion',
      category: 'MARKETING',
      body: 'Hello {{1}},\n\nExplore commercial property opportunities in {{2}}.\n\nProperty: {{3}}\nPrice: {{4}}\n\nContact our sales team for further information.',
      vars: ['{{1}}', '{{2}}', '{{3}}', '{{4}}']
    }
  ];

  for (const tpl of sampleDrafts) {
    await query(
      `INSERT INTO whatsapp_templates (
        provider_template_id, name, category, language, status, header_type,
        body_text, footer_text, variables, provider, is_draft
      )
      VALUES ($1, $2, $3, 'en', 'DRAFT', 'NONE', $4, 'Reply STOP to unsubscribe.', $5, 'meta_cloud', TRUE)
      ON CONFLICT (provider_template_id) DO NOTHING;`,
      [tpl.id, tpl.name, tpl.category, tpl.body, JSON.stringify(tpl.vars)]
    );
  }
}
