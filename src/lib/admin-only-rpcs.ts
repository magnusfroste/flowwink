/**
 * RPC:er som frontend anropar direkt och som medvetet INTE följer matrisen.
 *
 * Rollsvepets tredje varv fann klassen: SECURITY DEFINER-funktioner vars vakt
 * är en hårdkodad rollista (`has_role(auth.uid(),'admin') OR
 * has_role(auth.uid(),'writer') …`) i stället för `can_access_module()`.
 * Vakten sitter i funktionskroppen, så inget pg_policy-svep ser den, och
 * agent-rälsen träffar den aldrig (agent-execute enforcar matrisen själv innan
 * RPC:n körs). Men `supabase.rpc()` går rakt in i funktionen — det är den
 * obevakade dörren.
 *
 * 118 av dem konverterades i 20260821010000. De som står kvar här står kvar
 * MED SKÄL, ett per rad. Listan är inte en parkeringsplats: guardrail-testet
 * `frontend-rpcs-follow-the-matrix.guardrails.test.ts` kräver att varje
 * kvarvarande has_role-vaktad frontend-RPC finns här, OCH att varje post här
 * fortfarande är frontend-anropad och fortfarande has_role-vaktad. Konverterar
 * någon en av dem senare måste raden bort — annars faller testet.
 *
 * Enda konsumenten är guardrail-testet. Detta är en policyförteckning, inte
 * runtime-kod: den auktoriserar ingenting, den PINNAR ett beslut.
 */
export const ADMIN_ONLY_RPCS: Readonly<Record<string, string>> = {
  // ── Danger zone: destruktiva plattformsoperationer ───────────────────────
  // Gaterna ÄR produkten här (samma resonemang som reset_sandbox-klassen).
  // En modulbeviljad roll ska aldrig kunna radera en annan moduls data.
  admin_wipe_journal: 'Raderar huvudboken. Destruktiv plattformsoperation.',
  delete_subscription: 'Raderar ett abonnemang för alltid (bara ett som aldrig fakturerats). Samma admin-grind som delete-user; avsluta är modulrättigheten, att radera är en admins.',
  manage_fiscal_year: 'Definierar räkenskapsåret för hela huvudboken (period- och verifikationsnyckeln) — samma admin-grind som close_accounting_period.',
  close_accounting_period: 'Låser en månads verifikationer (Month close-fliken). Att stänga böckerna är en admin-handling, inte en modulrättighet; checklistan (month_close_checklist) följer matrisen.',
  reopen_accounting_period: 'Öppnar en stängd månad igen — undantaget, inte rättelsevägen (rättelser är spegelposter). Samma admin-grind som stängningen.',
  reset_site_data: 'Wipe av hela siten. Destruktiv plattformsoperation.',
  reset_module_data: 'Wipe per modul — kräver överblick över alla moduler, inte en.',
  seed_module_demo: 'Skriver demodata över skarpa tabeller.',
  enable_demo_cycle_cron: 'Plattformens cron-schema, inte en modulyta.',
  // ── Cron-schemaläggning: schemalägger godtycklig net.http_post (SSRF-yta) ──
  // Fick intern admin-vakt i 20260822040000 (var vaktlös → anon-körbar). Rätt
  // dimension är admin, inte modul: att schemalägga jobb är en plattforms-
  // operation, och bootstrap-vägen (module-bootstrap.ts) körs av admin.
  // Bara flowpilot-cron anropas från frontend (module-bootstrap); de övriga
  // schemaläggarna körs via service_role från edge och står därför INTE här —
  // guardrailen listar bara frontend-anropade RPC:er.
  register_flowpilot_cron: 'Schemalägger cron (net.http_post). Admin, inte modul.',
  flowpilot_cron_use_service_key: 'Skriver om cron-jobbens Authorization till vault-servicenyckeln (cron.alter_job). Samma dimension som register_flowpilot_cron.',
  // Skriver site_settings.modules — vilka moduler som ÖVER HUVUD TAGET finns.
  // Får aldrig grindas AV matrisen: den som saknar en modul måste ändå kunna
  // föda raden som gör modulen synlig för servern. Admin är rätt dimension.
  ensure_modules_settings: 'Sår modulraden (plattformskonfig). Får aldrig grindas av matrisen den föder.',
  disable_demo_cycle_cron: 'Plattformens cron-schema, inte en modulyta.',
  run_period_lock_tests: 'Testhärnesk för periodlåsen — plattformsverktyg.',
  instance_sync_status: 'Driftstatus för instansen (fyra lager). Plattformsyta.',
  // Läser cron.job + net._http_response för hela instansen — schemat är
  // plattformsnivå, inte en modulyta, och rapporten avslöjar vilka jobb som
  // pekar på en ANNAN instans. Samma dimension som register_flowpilot_cron
  // ovan: den som får schemalägga jobb får läsa schemat.
  cron_health_report: 'Läser instansens cron-schema och HTTP-fel. Plattformsyta, inte modul.',
  // Kvitterar integrationshälsa-notiser i site_settings.integration_health.
  // Integrationer är plattformskonfiguration — det finns ingen modulratt att
  // grinda på, och tillståndet spänner över varje modul som skickar mail,
  // söker på webben eller ringer en AI-provider. Samma dimension som
  // instance_sync_status och cron_health_report ovan: System-ytan är admin.
  acknowledge_integration_health:
    'Kvitterar integrationshälsa-notiser (System → Observability). Plattformsyta, inte modul.',

  // ── Matrisen kan inte grinda sig själv ───────────────────────────────────
  // En roll som fick sin modul via matrisen får inte kunna skriva om matrisen.
  reset_role_module_access: 'Skriver om matrisen. Får aldrig grindas AV matrisen.',
  reset_all_role_module_access: 'Skriver om matrisen. Får aldrig grindas AV matrisen.',

  // ── Vakten är inte en rollista — den är dynamisk eller ägarskapsbaserad ──
  // has_role() förekommer i kroppen, men med en VARIABEL roll ur datan
  // (approval-kedjans egna required_role) eller bara som admin-override på en
  // ägarskapsvakt. Det är inte klassen; att byta ut dem vore att ta bort en
  // funktion, inte en relik.
  advance_approval_step: 'has_role(actor, v_step.required_role) — kedjans egen roll, ur datan.',
  resolve_approval: 'has_role(uid, v_request.required_role) — förfrågans egen roll, ur datan.',
  update_cowork_document_extraction:
    'Ägarvakt (v_owner = v_uid) med admin-override. Modulgrind vore fel dial.',
  log_indirect_time: 'Vakten släpper redan in varje inloggad (auth.uid() IS NOT NULL).',

  // ── Destruktiv grind ─────────────────────────────────────────────────────
  // Suppressions/mall-upsert följer numera matrisratten `email` (roleGatable,
  // 20260821090000) — men mall-DELETE är destruktivt och förblir admin, samma
  // klass som deals DELETE.
  delete_email_template: 'Destruktiv grind — mallradering är admin-only med avsikt.',
  // ── Plattformsdiagnostik ───────────────────────────────────────────
  // Läses bara av System → Observability (adminOnly-gruppen). Räknar över
  // ALLA indexkällor på en gång (pages, kb, wiki, docs, handbook, documents) —
  // det finns ingen modul att grinda på; en modulbeviljad roll skulle se
  // andra modulers antal. Admin är rätt dimension.
  // Pulsens ratt: skriver pg_crons scheman för hela instansen och läser
  // job_run_details. Samma dimension som register_flowpilot_cron — den som
  // får schemalägga jobb får vrida takten. Ingen modul äger instansens puls.
  performance_mode_status: 'Läser instansens takt och pg_crons egen evidens. Plattformsyta, inte modul.',
  apply_performance_mode: 'Skriver alla plattformsjobbs scheman på en gång. Admin, inte modul.',
  knowledge_index_stats: 'Systemdiagnostik över alla källor — Observability är adminOnly, ingen modulyta.',
  // ── Plattformsläsare (2026-10-29, definer-svepet): systemets eget tillstånd, ingen moduls ──
  audit_logs_retention_status: 'Räknar auditloggens rader och gallringsläge — systemdiagnostik, Observability är adminOnly.',
  database_size_report: 'Läser databasens storlek mot kvoten, de största tabellerna och loggallringens läge — systemdiagnostik, Observability är adminOnly.',
  get_recent_migrations: 'Läser migrationsledgern (supabase_migrations) — plattformens version, ingen modulyta.',
  get_bootstrap_health: 'Läser en moduls bootstrap-hälsa mot seedarna — Modules-sidan är adminOnly.',
  demo_cycle_cron_status: 'Läser cron.job för demo-cykeln — plattformens schema, samma admin-grind som enable_demo_cycle_cron.',
  // ── Användaradministration: andra personers inloggning är admins, inte en moduls ──
  admin_mfa_status: 'Läser vilka konton som har en andra faktor (auth.mfa_factors) — användaradministration, samma grind som Users-sidan.',
  agent_day: 'Vad en ansluten agent gjorde — läses av en admin ELLER agentens ägare (ägarkontrollen står i kroppen). Agentadministration, inte en moduls; samma grind som Agents-sidan.',
  admin_user_sign_ins: 'Läser när varje person senast loggade in och var aktiv (auth.users, auth.sessions) — användaradministration, samma grind som Users-sidan.',
  // ── Externa systems nycklar: en nyckel är admins, inte en moduls ───────────
  set_mcp_source_key: 'Lägger nyckeln till en ansluten extern MCP-server i valvet (Integrations → Connected MCP servers). En modulroll ska aldrig kunna byta vilken nyckel plattformen skickar till ett annat system; Integrations-sidan är adminOnly.',
  admin_reset_mfa: 'Tar bort en kollegas andra faktor (tappad telefon). Återställningsvägen är admins — en modulroll ska aldrig kunna låsa upp en annan persons inloggning.',
};
