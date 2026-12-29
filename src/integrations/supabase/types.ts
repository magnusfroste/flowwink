export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      a2a_activity: {
        Row: {
          created_at: string
          direction: Database["public"]["Enums"]["a2a_direction"]
          duration_ms: number | null
          error_message: string | null
          id: string
          input: Json | null
          output: Json | null
          peer_id: string
          skill_name: string | null
          status: Database["public"]["Enums"]["a2a_activity_status"]
        }
        Insert: {
          created_at?: string
          direction: Database["public"]["Enums"]["a2a_direction"]
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          input?: Json | null
          output?: Json | null
          peer_id: string
          skill_name?: string | null
          status?: Database["public"]["Enums"]["a2a_activity_status"]
        }
        Update: {
          created_at?: string
          direction?: Database["public"]["Enums"]["a2a_direction"]
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          input?: Json | null
          output?: Json | null
          peer_id?: string
          skill_name?: string | null
          status?: Database["public"]["Enums"]["a2a_activity_status"]
        }
        Relationships: [
          {
            foreignKeyName: "a2a_activity_peer_id_fkey"
            columns: ["peer_id"]
            isOneToOne: false
            referencedRelation: "a2a_peers"
            referencedColumns: ["id"]
          },
        ]
      }
      a2a_peers: {
        Row: {
          api_key_id: string | null
          capabilities: Json
          created_at: string
          created_by: string | null
          gateway_token: string | null
          id: string
          inbound_token_hash: string | null
          invitation_metadata: Json
          invited_by_peer_id: string | null
          last_seen_at: string | null
          mcp_api_key: string | null
          name: string
          outbound_token: string | null
          request_count: number
          status: Database["public"]["Enums"]["a2a_peer_status"]
          toolset_groups: string[]
          transport: Database["public"]["Enums"]["peer_transport"]
          updated_at: string
          url: string | null
        }
        Insert: {
          api_key_id?: string | null
          capabilities?: Json
          created_at?: string
          created_by?: string | null
          gateway_token?: string | null
          id?: string
          inbound_token_hash?: string | null
          invitation_metadata?: Json
          invited_by_peer_id?: string | null
          last_seen_at?: string | null
          mcp_api_key?: string | null
          name: string
          outbound_token?: string | null
          request_count?: number
          status?: Database["public"]["Enums"]["a2a_peer_status"]
          toolset_groups?: string[]
          transport?: Database["public"]["Enums"]["peer_transport"]
          updated_at?: string
          url?: string | null
        }
        Update: {
          api_key_id?: string | null
          capabilities?: Json
          created_at?: string
          created_by?: string | null
          gateway_token?: string | null
          id?: string
          inbound_token_hash?: string | null
          invitation_metadata?: Json
          invited_by_peer_id?: string | null
          last_seen_at?: string | null
          mcp_api_key?: string | null
          name?: string
          outbound_token?: string | null
          request_count?: number
          status?: Database["public"]["Enums"]["a2a_peer_status"]
          toolset_groups?: string[]
          transport?: Database["public"]["Enums"]["peer_transport"]
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "a2a_peers_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "a2a_peers_invited_by_peer_id_fkey"
            columns: ["invited_by_peer_id"]
            isOneToOne: false
            referencedRelation: "a2a_peers"
            referencedColumns: ["id"]
          },
        ]
      }
      account_roles: {
        Row: {
          account_code: string
          created_at: string
          description: string | null
          id: string
          locale: string
          role: string
          updated_at: string
        }
        Insert: {
          account_code: string
          created_at?: string
          description?: string | null
          id?: string
          locale: string
          role: string
          updated_at?: string
        }
        Update: {
          account_code?: string
          created_at?: string
          description?: string | null
          id?: string
          locale?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      account_statement_sections: {
        Row: {
          account_code: string
          created_at: string
          description: string | null
          id: string
          locale: string
          section: string
        }
        Insert: {
          account_code: string
          created_at?: string
          description?: string | null
          id?: string
          locale: string
          section: string
        }
        Update: {
          account_code?: string
          created_at?: string
          description?: string | null
          id?: string
          locale?: string
          section?: string
        }
        Relationships: []
      }
      account_tax_boxes: {
        Row: {
          account_code: string
          box_code: string
          created_at: string
          locale: string
          source: string
        }
        Insert: {
          account_code: string
          box_code: string
          created_at?: string
          locale: string
          source?: string
        }
        Update: {
          account_code?: string
          box_code?: string
          created_at?: string
          locale?: string
          source?: string
        }
        Relationships: []
      }
      accounting_corrections: {
        Row: {
          agent_source: string | null
          corrected_account_code: string
          corrected_by: string | null
          corrected_vat_code: string | null
          created_at: string
          description_pattern: string | null
          id: string
          journal_entry_id: string | null
          original_account_code: string
          original_vat_code: string | null
          partner_id: string | null
          reason: string | null
          vendor_id: string | null
        }
        Insert: {
          agent_source?: string | null
          corrected_account_code: string
          corrected_by?: string | null
          corrected_vat_code?: string | null
          created_at?: string
          description_pattern?: string | null
          id?: string
          journal_entry_id?: string | null
          original_account_code: string
          original_vat_code?: string | null
          partner_id?: string | null
          reason?: string | null
          vendor_id?: string | null
        }
        Update: {
          agent_source?: string | null
          corrected_account_code?: string
          corrected_by?: string | null
          corrected_vat_code?: string | null
          created_at?: string
          description_pattern?: string | null
          id?: string
          journal_entry_id?: string | null
          original_account_code?: string
          original_vat_code?: string | null
          partner_id?: string | null
          reason?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounting_corrections_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_corrections_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_corrections_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_corrections_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_corrections_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_corrections_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "accounting_corrections_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      accounting_periods: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          entry_count: number | null
          fiscal_year: number
          id: string
          notes: string | null
          period_month: number
          reopened_at: string | null
          reopened_by: string | null
          status: Database["public"]["Enums"]["accounting_period_status"]
          total_credit_cents: number | null
          total_debit_cents: number | null
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          entry_count?: number | null
          fiscal_year: number
          id?: string
          notes?: string | null
          period_month: number
          reopened_at?: string | null
          reopened_by?: string | null
          status?: Database["public"]["Enums"]["accounting_period_status"]
          total_credit_cents?: number | null
          total_debit_cents?: number | null
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          entry_count?: number | null
          fiscal_year?: number
          id?: string
          notes?: string | null
          period_month?: number
          reopened_at?: string | null
          reopened_by?: string | null
          status?: Database["public"]["Enums"]["accounting_period_status"]
          total_credit_cents?: number | null
          total_debit_cents?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      accounting_templates: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          is_system: boolean
          keywords: string[] | null
          locale: string
          template_lines: Json
          template_name: string
          updated_at: string
          usage_count: number
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          is_system?: boolean
          keywords?: string[] | null
          locale?: string
          template_lines?: Json
          template_name: string
          updated_at?: string
          usage_count?: number
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          is_system?: boolean
          keywords?: string[] | null
          locale?: string
          template_lines?: Json
          template_name?: string
          updated_at?: string
          usage_count?: number
        }
        Relationships: []
      }
      activities: {
        Row: {
          activity_type: string
          assigned_to: string | null
          body: string | null
          created_at: string
          created_by: string | null
          done_at: string | null
          due_at: string | null
          entity_id: string
          entity_type: string
          id: string
          metadata: Json
          subject: string | null
          updated_at: string
        }
        Insert: {
          activity_type: string
          assigned_to?: string | null
          body?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_at?: string | null
          entity_id: string
          entity_type: string
          id?: string
          metadata?: Json
          subject?: string | null
          updated_at?: string
        }
        Update: {
          activity_type?: string
          assigned_to?: string | null
          body?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_at?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          metadata?: Json
          subject?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ad_campaigns: {
        Row: {
          budget_cents: number
          created_at: string
          created_by: string | null
          currency: string
          end_date: string | null
          external_id: string | null
          id: string
          metrics: Json
          name: string
          objective: string | null
          platform: string
          spent_cents: number
          start_date: string | null
          status: string
          target_audience: Json
          updated_at: string
          utm_campaign: string | null
        }
        Insert: {
          budget_cents?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          end_date?: string | null
          external_id?: string | null
          id?: string
          metrics?: Json
          name: string
          objective?: string | null
          platform?: string
          spent_cents?: number
          start_date?: string | null
          status?: string
          target_audience?: Json
          updated_at?: string
          utm_campaign?: string | null
        }
        Update: {
          budget_cents?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          end_date?: string | null
          external_id?: string | null
          id?: string
          metrics?: Json
          name?: string
          objective?: string | null
          platform?: string
          spent_cents?: number
          start_date?: string | null
          status?: string
          target_audience?: Json
          updated_at?: string
          utm_campaign?: string | null
        }
        Relationships: []
      }
      ad_creatives: {
        Row: {
          body: string | null
          campaign_id: string
          created_at: string
          cta_text: string | null
          headline: string | null
          id: string
          image_url: string | null
          performance: Json
          status: string
          type: string
          updated_at: string
        }
        Insert: {
          body?: string | null
          campaign_id: string
          created_at?: string
          cta_text?: string | null
          headline?: string | null
          id?: string
          image_url?: string | null
          performance?: Json
          status?: string
          type?: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          campaign_id?: string
          created_at?: string
          cta_text?: string | null
          headline?: string | null
          id?: string
          image_url?: string | null
          performance?: Json
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_creatives_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ad_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      addresses: {
        Row: {
          address_type: string
          city: string | null
          country: string | null
          created_at: string
          id: string
          is_primary: boolean
          label: string | null
          notes: string | null
          owner_id: string
          owner_type: string
          phone: string | null
          postal_code: string | null
          state: string | null
          street: string | null
          street2: string | null
          updated_at: string
        }
        Insert: {
          address_type?: string
          city?: string | null
          country?: string | null
          created_at?: string
          id?: string
          is_primary?: boolean
          label?: string | null
          notes?: string | null
          owner_id: string
          owner_type: string
          phone?: string | null
          postal_code?: string | null
          state?: string | null
          street?: string | null
          street2?: string | null
          updated_at?: string
        }
        Update: {
          address_type?: string
          city?: string | null
          country?: string | null
          created_at?: string
          id?: string
          is_primary?: boolean
          label?: string | null
          notes?: string | null
          owner_id?: string
          owner_type?: string
          phone?: string | null
          postal_code?: string | null
          state?: string | null
          street?: string | null
          street2?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      agent_activity: {
        Row: {
          agent: Database["public"]["Enums"]["agent_type"]
          approval_request_id: string | null
          conversation_id: string | null
          created_at: string
          duration_ms: number | null
          error_message: string | null
          id: string
          input: Json | null
          log_message: string | null
          log_type: string | null
          outcome_data: Json | null
          outcome_evaluated_at: string | null
          outcome_status:
            | Database["public"]["Enums"]["activity_outcome_status"]
            | null
          output: Json | null
          skill_id: string | null
          skill_name: string | null
          status: Database["public"]["Enums"]["agent_activity_status"]
          token_usage: Json | null
          trace_id: string | null
        }
        Insert: {
          agent?: Database["public"]["Enums"]["agent_type"]
          approval_request_id?: string | null
          conversation_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          input?: Json | null
          log_message?: string | null
          log_type?: string | null
          outcome_data?: Json | null
          outcome_evaluated_at?: string | null
          outcome_status?:
            | Database["public"]["Enums"]["activity_outcome_status"]
            | null
          output?: Json | null
          skill_id?: string | null
          skill_name?: string | null
          status?: Database["public"]["Enums"]["agent_activity_status"]
          token_usage?: Json | null
          trace_id?: string | null
        }
        Update: {
          agent?: Database["public"]["Enums"]["agent_type"]
          approval_request_id?: string | null
          conversation_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          input?: Json | null
          log_message?: string | null
          log_type?: string | null
          outcome_data?: Json | null
          outcome_evaluated_at?: string | null
          outcome_status?:
            | Database["public"]["Enums"]["activity_outcome_status"]
            | null
          output?: Json | null
          skill_id?: string | null
          skill_name?: string | null
          status?: Database["public"]["Enums"]["agent_activity_status"]
          token_usage?: Json | null
          trace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_activity_approval_request_id_fkey"
            columns: ["approval_request_id"]
            isOneToOne: false
            referencedRelation: "approval_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_activity_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "agent_skills"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_audit_trail: {
        Row: {
          after_snapshot: Json | null
          agent_type: string | null
          before_snapshot: Json | null
          caller_api_key_id: string | null
          caller_user_id: string | null
          conversation_id: string | null
          created_at: string
          crud_action: string
          diff: Json | null
          entity_id: string | null
          error_message: string | null
          exported_at: string | null
          id: string
          occurred_at: string
          request_payload: Json
          request_payload_sha256: string
          retention_until: string | null
          skill_id: string | null
          skill_name: string | null
          success: boolean
          table_name: string
          trace_id: string | null
        }
        Insert: {
          after_snapshot?: Json | null
          agent_type?: string | null
          before_snapshot?: Json | null
          caller_api_key_id?: string | null
          caller_user_id?: string | null
          conversation_id?: string | null
          created_at?: string
          crud_action: string
          diff?: Json | null
          entity_id?: string | null
          error_message?: string | null
          exported_at?: string | null
          id?: string
          occurred_at?: string
          request_payload?: Json
          request_payload_sha256: string
          retention_until?: string | null
          skill_id?: string | null
          skill_name?: string | null
          success?: boolean
          table_name: string
          trace_id?: string | null
        }
        Update: {
          after_snapshot?: Json | null
          agent_type?: string | null
          before_snapshot?: Json | null
          caller_api_key_id?: string | null
          caller_user_id?: string | null
          conversation_id?: string | null
          created_at?: string
          crud_action?: string
          diff?: Json | null
          entity_id?: string | null
          error_message?: string | null
          exported_at?: string | null
          id?: string
          occurred_at?: string
          request_payload?: Json
          request_payload_sha256?: string
          retention_until?: string | null
          skill_id?: string | null
          skill_name?: string | null
          success?: boolean
          table_name?: string
          trace_id?: string | null
        }
        Relationships: []
      }
      agent_automations: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          enabled: boolean
          executor: string
          id: string
          idle_run_count: number
          last_error: string | null
          last_triggered_at: string | null
          last_work_at: string | null
          name: string
          next_run_at: string | null
          run_count: number
          skill_arguments: Json
          skill_id: string | null
          skill_name: string | null
          trigger_config: Json
          trigger_type: Database["public"]["Enums"]["automation_trigger_type"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          enabled?: boolean
          executor?: string
          id?: string
          idle_run_count?: number
          last_error?: string | null
          last_triggered_at?: string | null
          last_work_at?: string | null
          name: string
          next_run_at?: string | null
          run_count?: number
          skill_arguments?: Json
          skill_id?: string | null
          skill_name?: string | null
          trigger_config?: Json
          trigger_type?: Database["public"]["Enums"]["automation_trigger_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          enabled?: boolean
          executor?: string
          id?: string
          idle_run_count?: number
          last_error?: string | null
          last_triggered_at?: string | null
          last_work_at?: string | null
          name?: string
          next_run_at?: string | null
          run_count?: number
          skill_arguments?: Json
          skill_id?: string | null
          skill_name?: string | null
          trigger_config?: Json
          trigger_type?: Database["public"]["Enums"]["automation_trigger_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_automations_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "agent_skills"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_events: {
        Row: {
          created_at: string
          event_name: string
          id: string
          last_error: string | null
          payload: Json
          processed_at: string | null
          processed_count: number
          source: string
        }
        Insert: {
          created_at?: string
          event_name: string
          id?: string
          last_error?: string | null
          payload?: Json
          processed_at?: string | null
          processed_count?: number
          source?: string
        }
        Update: {
          created_at?: string
          event_name?: string
          id?: string
          last_error?: string | null
          payload?: Json
          processed_at?: string | null
          processed_count?: number
          source?: string
        }
        Relationships: []
      }
      agent_locks: {
        Row: {
          expires_at: string
          lane: string
          locked_at: string
          locked_by: string
        }
        Insert: {
          expires_at?: string
          lane: string
          locked_at?: string
          locked_by: string
        }
        Update: {
          expires_at?: string
          lane?: string
          locked_at?: string
          locked_by?: string
        }
        Relationships: []
      }
      agent_memory: {
        Row: {
          category: Database["public"]["Enums"]["agent_memory_category"]
          created_at: string
          created_by: Database["public"]["Enums"]["agent_type"]
          embedding: string | null
          expires_at: string | null
          id: string
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          category?: Database["public"]["Enums"]["agent_memory_category"]
          created_at?: string
          created_by?: Database["public"]["Enums"]["agent_type"]
          embedding?: string | null
          expires_at?: string | null
          id?: string
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          category?: Database["public"]["Enums"]["agent_memory_category"]
          created_at?: string
          created_by?: Database["public"]["Enums"]["agent_type"]
          embedding?: string | null
          expires_at?: string | null
          id?: string
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      agent_objective_activities: {
        Row: {
          activity_id: string
          created_at: string
          objective_id: string
        }
        Insert: {
          activity_id: string
          created_at?: string
          objective_id: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          objective_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_objective_activities_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "agent_activity"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_objective_activities_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "agent_objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_objectives: {
        Row: {
          completed_at: string | null
          constraints: Json
          created_at: string
          created_by: string | null
          goal: string
          id: string
          locked_at: string | null
          locked_by: string | null
          progress: Json
          status: Database["public"]["Enums"]["agent_objective_status"]
          success_criteria: Json
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          constraints?: Json
          created_at?: string
          created_by?: string | null
          goal: string
          id?: string
          locked_at?: string | null
          locked_by?: string | null
          progress?: Json
          status?: Database["public"]["Enums"]["agent_objective_status"]
          success_criteria?: Json
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          constraints?: Json
          created_at?: string
          created_by?: string | null
          goal?: string
          id?: string
          locked_at?: string | null
          locked_by?: string | null
          progress?: Json
          status?: Database["public"]["Enums"]["agent_objective_status"]
          success_criteria?: Json
          updated_at?: string
        }
        Relationships: []
      }
      agent_runs: {
        Row: {
          agent: string
          cursor: number
          objective_id: string | null
          paused_reason: string | null
          plan: Json | null
          resume_after: string | null
          started_at: string
          status: string
          trace_id: string
          updated_at: string
        }
        Insert: {
          agent?: string
          cursor?: number
          objective_id?: string | null
          paused_reason?: string | null
          plan?: Json | null
          resume_after?: string | null
          started_at?: string
          status?: string
          trace_id: string
          updated_at?: string
        }
        Update: {
          agent?: string
          cursor?: number
          objective_id?: string | null
          paused_reason?: string | null
          plan?: Json | null
          resume_after?: string | null
          started_at?: string
          status?: string
          trace_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      agent_skill_packs: {
        Row: {
          created_at: string
          description: string | null
          id: string
          installed: boolean
          installed_at: string | null
          name: string
          skills: Json
          version: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          installed?: boolean
          installed_at?: string | null
          name: string
          skills?: Json
          version?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          installed?: boolean
          installed_at?: string | null
          name?: string
          skills?: Json
          version?: string
        }
        Relationships: []
      }
      agent_skills: {
        Row: {
          category: Database["public"]["Enums"]["agent_skill_category"]
          created_at: string
          description: string | null
          enabled: boolean
          handler: string
          id: string
          instructions: string | null
          mcp_exposed: boolean | null
          name: string
          origin: Database["public"]["Enums"]["skill_origin"]
          quarantine_reason: string | null
          quarantined_at: string | null
          requires: Json | null
          requires_staging: boolean
          scope: Database["public"]["Enums"]["agent_scope"]
          tool_definition: Json
          trust_level: Database["public"]["Enums"]["skill_trust_level"]
          updated_at: string
        }
        Insert: {
          category?: Database["public"]["Enums"]["agent_skill_category"]
          created_at?: string
          description?: string | null
          enabled?: boolean
          handler: string
          id?: string
          instructions?: string | null
          mcp_exposed?: boolean | null
          name: string
          origin?: Database["public"]["Enums"]["skill_origin"]
          quarantine_reason?: string | null
          quarantined_at?: string | null
          requires?: Json | null
          requires_staging?: boolean
          scope?: Database["public"]["Enums"]["agent_scope"]
          tool_definition?: Json
          trust_level?: Database["public"]["Enums"]["skill_trust_level"]
          updated_at?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["agent_skill_category"]
          created_at?: string
          description?: string | null
          enabled?: boolean
          handler?: string
          id?: string
          instructions?: string | null
          mcp_exposed?: boolean | null
          name?: string
          origin?: Database["public"]["Enums"]["skill_origin"]
          quarantine_reason?: string | null
          quarantined_at?: string | null
          requires?: Json | null
          requires_staging?: boolean
          scope?: Database["public"]["Enums"]["agent_scope"]
          tool_definition?: Json
          trust_level?: Database["public"]["Enums"]["skill_trust_level"]
          updated_at?: string
        }
        Relationships: []
      }
      agent_tasks: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          created_by: string
          due_at: string
          id: string
          last_error: string | null
          leased_until: string | null
          max_attempts: number
          outcome: string | null
          priority: number
          reason: string
          session_id: string | null
          skill_arguments: Json
          skill_name: string
          status: string
          subject_id: string | null
          subject_type: string | null
        }
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          created_by?: string
          due_at?: string
          id?: string
          last_error?: string | null
          leased_until?: string | null
          max_attempts?: number
          outcome?: string | null
          priority?: number
          reason: string
          session_id?: string | null
          skill_arguments?: Json
          skill_name: string
          status?: string
          subject_id?: string | null
          subject_type?: string | null
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          created_by?: string
          due_at?: string
          id?: string
          last_error?: string | null
          leased_until?: string | null
          max_attempts?: number
          outcome?: string | null
          priority?: number
          reason?: string
          session_id?: string | null
          skill_arguments?: Json
          skill_name?: string
          status?: string
          subject_id?: string | null
          subject_type?: string | null
        }
        Relationships: []
      }
      agent_trust_policies: {
        Row: {
          actor: string
          created_at: string
          created_by: string | null
          effective_trust_level: string
          id: string
          note: string | null
          skill_category: string | null
          skill_name: string | null
        }
        Insert: {
          actor?: string
          created_at?: string
          created_by?: string | null
          effective_trust_level: string
          id?: string
          note?: string | null
          skill_category?: string | null
          skill_name?: string | null
        }
        Update: {
          actor?: string
          created_at?: string
          created_by?: string | null
          effective_trust_level?: string
          id?: string
          note?: string | null
          skill_category?: string | null
          skill_name?: string | null
        }
        Relationships: []
      }
      agent_workflows: {
        Row: {
          created_at: string
          description: string | null
          enabled: boolean
          id: string
          last_error: string | null
          last_run_at: string | null
          name: string
          run_count: number
          steps: Json
          trigger_config: Json | null
          trigger_type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          name: string
          run_count?: number
          steps?: Json
          trigger_config?: Json | null
          trigger_type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          name?: string
          run_count?: number
          steps?: Json
          trigger_config?: Json | null
          trigger_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_usage_logs: {
        Row: {
          completion_tokens: number
          conversation_id: string | null
          created_at: string
          error: string | null
          id: string
          latency_ms: number | null
          metadata: Json
          model: string | null
          prompt_tokens: number
          provider: string | null
          request_id: string | null
          source: string
          status: string
          total_tokens: number
          user_id: string | null
        }
        Insert: {
          completion_tokens?: number
          conversation_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          latency_ms?: number | null
          metadata?: Json
          model?: string | null
          prompt_tokens?: number
          provider?: string | null
          request_id?: string | null
          source: string
          status?: string
          total_tokens?: number
          user_id?: string | null
        }
        Update: {
          completion_tokens?: number
          conversation_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          latency_ms?: number | null
          metadata?: Json
          model?: string | null
          prompt_tokens?: number
          provider?: string | null
          request_id?: string | null
          source?: string
          status?: string
          total_tokens?: number
          user_id?: string | null
        }
        Relationships: []
      }
      analytic_accounts: {
        Row: {
          account_type: string
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          project_id: string | null
          updated_at: string
        }
        Insert: {
          account_type?: string
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Update: {
          account_type?: string
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytic_accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "analytic_account_balances"
            referencedColumns: ["analytic_account_id"]
          },
          {
            foreignKeyName: "analytic_accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "analytic_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytic_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      analytic_lines: {
        Row: {
          account_code: string | null
          amount_cents: number
          analytic_account_id: string
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          entry_date: string
          id: string
          journal_entry_id: string | null
          journal_entry_line_id: string | null
        }
        Insert: {
          account_code?: string | null
          amount_cents: number
          analytic_account_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          entry_date: string
          id?: string
          journal_entry_id?: string | null
          journal_entry_line_id?: string | null
        }
        Update: {
          account_code?: string | null
          amount_cents?: number
          analytic_account_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          entry_date?: string
          id?: string
          journal_entry_id?: string | null
          journal_entry_line_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytic_lines_analytic_account_id_fkey"
            columns: ["analytic_account_id"]
            isOneToOne: false
            referencedRelation: "analytic_account_balances"
            referencedColumns: ["analytic_account_id"]
          },
          {
            foreignKeyName: "analytic_lines_analytic_account_id_fkey"
            columns: ["analytic_account_id"]
            isOneToOne: false
            referencedRelation: "analytic_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytic_lines_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytic_lines_journal_entry_line_id_fkey"
            columns: ["journal_entry_line_id"]
            isOneToOne: false
            referencedRelation: "journal_entry_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          person_steered: boolean
          revoked_at: string | null
          scopes: string[] | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          person_steered?: boolean
          revoked_at?: string | null
          scopes?: string[] | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          person_steered?: boolean
          revoked_at?: string | null
          scopes?: string[] | null
        }
        Relationships: []
      }
      application_stages: {
        Row: {
          application_id: string
          changed_by: string | null
          comment: string | null
          created_at: string
          from_stage: Database["public"]["Enums"]["application_stage"] | null
          id: string
          to_stage: Database["public"]["Enums"]["application_stage"]
        }
        Insert: {
          application_id: string
          changed_by?: string | null
          comment?: string | null
          created_at?: string
          from_stage?: Database["public"]["Enums"]["application_stage"] | null
          id?: string
          to_stage: Database["public"]["Enums"]["application_stage"]
        }
        Update: {
          application_id?: string
          changed_by?: string | null
          comment?: string | null
          created_at?: string
          from_stage?: Database["public"]["Enums"]["application_stage"] | null
          id?: string
          to_stage?: Database["public"]["Enums"]["application_stage"]
        }
        Relationships: [
          {
            foreignKeyName: "application_stages_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          ai_reasoning: string | null
          ai_score: number | null
          ai_summary: string | null
          assigned_recruiter_id: string | null
          candidate_email: string
          candidate_name: string
          candidate_phone: string | null
          confidence_level: string | null
          cover_letter: string | null
          created_at: string
          detected_skills: string[] | null
          employee_id: string | null
          hired_at: string | null
          id: string
          job_posting_id: string
          linkedin_url: string | null
          match_breakdown: Json
          matching_skills: string[] | null
          meta: Json
          missing_skills: string[] | null
          parsed_resume: Json
          recommendation: string | null
          rejected_reason: string | null
          resume_url: string | null
          source: string
          stage: Database["public"]["Enums"]["application_stage"]
          updated_at: string
        }
        Insert: {
          ai_reasoning?: string | null
          ai_score?: number | null
          ai_summary?: string | null
          assigned_recruiter_id?: string | null
          candidate_email: string
          candidate_name: string
          candidate_phone?: string | null
          confidence_level?: string | null
          cover_letter?: string | null
          created_at?: string
          detected_skills?: string[] | null
          employee_id?: string | null
          hired_at?: string | null
          id?: string
          job_posting_id: string
          linkedin_url?: string | null
          match_breakdown?: Json
          matching_skills?: string[] | null
          meta?: Json
          missing_skills?: string[] | null
          parsed_resume?: Json
          recommendation?: string | null
          rejected_reason?: string | null
          resume_url?: string | null
          source?: string
          stage?: Database["public"]["Enums"]["application_stage"]
          updated_at?: string
        }
        Update: {
          ai_reasoning?: string | null
          ai_score?: number | null
          ai_summary?: string | null
          assigned_recruiter_id?: string | null
          candidate_email?: string
          candidate_name?: string
          candidate_phone?: string | null
          confidence_level?: string | null
          cover_letter?: string | null
          created_at?: string
          detected_skills?: string[] | null
          employee_id?: string | null
          hired_at?: string | null
          id?: string
          job_posting_id?: string
          linkedin_url?: string | null
          match_breakdown?: Json
          matching_skills?: string[] | null
          meta?: Json
          missing_skills?: string[] | null
          parsed_resume?: Json
          recommendation?: string | null
          rejected_reason?: string | null
          resume_url?: string | null
          source?: string
          stage?: Database["public"]["Enums"]["application_stage"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_assigned_recruiter_id_fkey"
            columns: ["assigned_recruiter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_assigned_recruiter_id_fkey"
            columns: ["assigned_recruiter_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_job_posting_id_fkey"
            columns: ["job_posting_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_chains: {
        Row: {
          created_at: string
          entity_type: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          entity_type: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          entity_type?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      approval_decisions: {
        Row: {
          comment: string | null
          created_at: string
          decided_by: string
          decided_role: Database["public"]["Enums"]["app_role"]
          decision: Database["public"]["Enums"]["approval_decision_kind"]
          id: string
          request_id: string
          step_sort_order: number | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          decided_by: string
          decided_role: Database["public"]["Enums"]["app_role"]
          decision: Database["public"]["Enums"]["approval_decision_kind"]
          id?: string
          request_id: string
          step_sort_order?: number | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          decided_by?: string
          decided_role?: Database["public"]["Enums"]["app_role"]
          decision?: Database["public"]["Enums"]["approval_decision_kind"]
          id?: string
          request_id?: string
          step_sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "approval_decisions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "approval_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_delegations: {
        Row: {
          created_at: string
          ends_at: string | null
          from_user: string
          id: string
          starts_at: string
          to_user: string
        }
        Insert: {
          created_at?: string
          ends_at?: string | null
          from_user: string
          id?: string
          starts_at?: string
          to_user: string
        }
        Update: {
          created_at?: string
          ends_at?: string | null
          from_user?: string
          id?: string
          starts_at?: string
          to_user?: string
        }
        Relationships: []
      }
      approval_group_members: {
        Row: {
          group_id: string
          user_id: string
        }
        Insert: {
          group_id: string
          user_id: string
        }
        Update: {
          group_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approval_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "approval_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_groups: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      approval_requests: {
        Row: {
          amount_cents: number | null
          chain_id: string | null
          context: Json | null
          created_at: string
          currency: string
          current_step: number | null
          entity_id: string
          entity_type: string
          executed_at: string | null
          id: string
          reason: string | null
          requested_by: string | null
          required_role: Database["public"]["Enums"]["app_role"]
          resolved_at: string | null
          resolved_by: string | null
          rule_id: string | null
          status: Database["public"]["Enums"]["approval_status"]
          step_entered_at: string | null
          updated_at: string
        }
        Insert: {
          amount_cents?: number | null
          chain_id?: string | null
          context?: Json | null
          created_at?: string
          currency?: string
          current_step?: number | null
          entity_id: string
          entity_type: string
          executed_at?: string | null
          id?: string
          reason?: string | null
          requested_by?: string | null
          required_role?: Database["public"]["Enums"]["app_role"]
          resolved_at?: string | null
          resolved_by?: string | null
          rule_id?: string | null
          status?: Database["public"]["Enums"]["approval_status"]
          step_entered_at?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number | null
          chain_id?: string | null
          context?: Json | null
          created_at?: string
          currency?: string
          current_step?: number | null
          entity_id?: string
          entity_type?: string
          executed_at?: string | null
          id?: string
          reason?: string | null
          requested_by?: string | null
          required_role?: Database["public"]["Enums"]["app_role"]
          resolved_at?: string | null
          resolved_by?: string | null
          rule_id?: string | null
          status?: Database["public"]["Enums"]["approval_status"]
          step_entered_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "approval_requests_chain_id_fkey"
            columns: ["chain_id"]
            isOneToOne: false
            referencedRelation: "approval_chains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_requests_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "approval_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      approval_rules: {
        Row: {
          amount_threshold_cents: number | null
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          entity_type: string
          id: string
          is_active: boolean
          name: string
          priority: number
          required_role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        Insert: {
          amount_threshold_cents?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          entity_type: string
          id?: string
          is_active?: boolean
          name: string
          priority?: number
          required_role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          amount_threshold_cents?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          entity_type?: string
          id?: string
          is_active?: boolean
          name?: string
          priority?: number
          required_role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      approval_steps: {
        Row: {
          chain_id: string
          created_at: string
          escalate_after_hours: number | null
          group_id: string | null
          id: string
          min_approvals: number
          required_role: Database["public"]["Enums"]["app_role"] | null
          sort_order: number
        }
        Insert: {
          chain_id: string
          created_at?: string
          escalate_after_hours?: number | null
          group_id?: string | null
          id?: string
          min_approvals?: number
          required_role?: Database["public"]["Enums"]["app_role"] | null
          sort_order: number
        }
        Update: {
          chain_id?: string
          created_at?: string
          escalate_after_hours?: number | null
          group_id?: string | null
          id?: string
          min_approvals?: number
          required_role?: Database["public"]["Enums"]["app_role"] | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "approval_steps_chain_id_fkey"
            columns: ["chain_id"]
            isOneToOne: false
            referencedRelation: "approval_chains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_steps_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "approval_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_revaluations: {
        Row: {
          amount_cents: number
          asset_id: string
          created_at: string
          id: string
          journal_entry_id: string | null
          new_value_cents: number
          reason: string | null
          revaluation_date: string
        }
        Insert: {
          amount_cents: number
          asset_id: string
          created_at?: string
          id?: string
          journal_entry_id?: string | null
          new_value_cents: number
          reason?: string | null
          revaluation_date?: string
        }
        Update: {
          amount_cents?: number
          asset_id?: string
          created_at?: string
          id?: string
          journal_entry_id?: string | null
          new_value_cents?: number
          reason?: string | null
          revaluation_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_revaluations_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "fixed_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_entries: {
        Row: {
          break_minutes: number
          clock_in: string
          clock_out: string | null
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          source: string
          total_minutes: number | null
          updated_at: string
        }
        Insert: {
          break_minutes?: number
          clock_in: string
          clock_out?: string | null
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          source?: string
          total_minutes?: number | null
          updated_at?: string
        }
        Update: {
          break_minutes?: number
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          source?: string
          total_minutes?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: Json | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      auth_events: {
        Row: {
          browser: string | null
          city: string | null
          country: string | null
          created_at: string
          device_type: string | null
          email: string | null
          event_type: string
          id: string
          ip_address: string | null
          metadata: Json
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          email?: string | null
          event_type: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          email?: string | null
          event_type?: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      autonomy_test_runs: {
        Row: {
          created_at: string
          duration_ms: number
          id: string
          l9_accuracy: number | null
          layers: number[]
          results: Json
          summary: Json
          triggered_by: string
        }
        Insert: {
          created_at?: string
          duration_ms?: number
          id?: string
          l9_accuracy?: number | null
          layers?: number[]
          results?: Json
          summary?: Json
          triggered_by?: string
        }
        Update: {
          created_at?: string
          duration_ms?: number
          id?: string
          l9_accuracy?: number | null
          layers?: number[]
          results?: Json
          summary?: Json
          triggered_by?: string
        }
        Relationships: []
      }
      back_in_stock_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          notified_at: string | null
          product_id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          notified_at?: string | null
          product_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          notified_at?: string | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "back_in_stock_requests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_accounts: {
        Row: {
          account_number: string | null
          archived: boolean
          created_at: string
          currency: string
          gl_account: string
          id: string
          is_default: boolean
          name: string
          notes: string | null
          stripe_account_id: string | null
          updated_at: string
        }
        Insert: {
          account_number?: string | null
          archived?: boolean
          created_at?: string
          currency?: string
          gl_account?: string
          id?: string
          is_default?: boolean
          name: string
          notes?: string | null
          stripe_account_id?: string | null
          updated_at?: string
        }
        Update: {
          account_number?: string | null
          archived?: boolean
          created_at?: string
          currency?: string
          gl_account?: string
          id?: string
          is_default?: boolean
          name?: string
          notes?: string | null
          stripe_account_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      bank_feed_connections: {
        Row: {
          bank_account_id: string | null
          config: Json
          created_at: string
          created_by: string | null
          external_ref: string | null
          id: string
          last_error: string | null
          last_sync_at: string | null
          provider: string
          status: string
          updated_at: string
        }
        Insert: {
          bank_account_id?: string | null
          config?: Json
          created_at?: string
          created_by?: string | null
          external_ref?: string | null
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          provider: string
          status?: string
          updated_at?: string
        }
        Update: {
          bank_account_id?: string | null
          config?: Json
          created_at?: string
          created_by?: string | null
          external_ref?: string | null
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          provider?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      bank_import_batches: {
        Row: {
          created_at: string
          created_by: string | null
          error_count: number
          error_message: string | null
          file_name: string | null
          id: string
          imported_count: number
          metadata: Json
          skipped_count: number
          source: string
          status: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          error_count?: number
          error_message?: string | null
          file_name?: string | null
          id?: string
          imported_count?: number
          metadata?: Json
          skipped_count?: number
          source: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          error_count?: number
          error_message?: string | null
          file_name?: string | null
          id?: string
          imported_count?: number
          metadata?: Json
          skipped_count?: number
          source?: string
          status?: string
        }
        Relationships: []
      }
      bank_transactions: {
        Row: {
          amount_cents: number
          bank_account_id: string | null
          batch_id: string | null
          counterparty: string | null
          created_at: string
          currency: string
          description: string | null
          external_id: string | null
          id: string
          journal_entry_id: string | null
          matched_amount_cents: number
          matched_rule_id: string | null
          raw_data: Json
          reference: string | null
          source: string
          status: string
          suggested_account_code: string | null
          transaction_date: string
          updated_at: string
          value_date: string | null
        }
        Insert: {
          amount_cents: number
          bank_account_id?: string | null
          batch_id?: string | null
          counterparty?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          external_id?: string | null
          id?: string
          journal_entry_id?: string | null
          matched_amount_cents?: number
          matched_rule_id?: string | null
          raw_data?: Json
          reference?: string | null
          source: string
          status?: string
          suggested_account_code?: string | null
          transaction_date: string
          updated_at?: string
          value_date?: string | null
        }
        Update: {
          amount_cents?: number
          bank_account_id?: string | null
          batch_id?: string | null
          counterparty?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          external_id?: string | null
          id?: string
          journal_entry_id?: string | null
          matched_amount_cents?: number
          matched_rule_id?: string | null
          raw_data?: Json
          reference?: string | null
          source?: string
          status?: string
          suggested_account_code?: string | null
          transaction_date?: string
          updated_at?: string
          value_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_transactions_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_transactions_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "bank_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_transactions_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_transactions_matched_rule_id_fkey"
            columns: ["matched_rule_id"]
            isOneToOne: false
            referencedRelation: "reconciliation_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      benefit_plans: {
        Row: {
          benefit_type: string
          created_at: string
          currency: string
          description: string | null
          employee_cost_cents: number
          employer_cost_cents: number
          id: string
          is_active: boolean
          name: string
          provider: string | null
          updated_at: string
        }
        Insert: {
          benefit_type?: string
          created_at?: string
          currency?: string
          description?: string | null
          employee_cost_cents?: number
          employer_cost_cents?: number
          id?: string
          is_active?: boolean
          name: string
          provider?: string | null
          updated_at?: string
        }
        Update: {
          benefit_type?: string
          created_at?: string
          currency?: string
          description?: string | null
          employee_cost_cents?: number
          employer_cost_cents?: number
          id?: string
          is_active?: boolean
          name?: string
          provider?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      beta_test_exchanges: {
        Row: {
          content: string
          created_at: string
          direction: string
          id: string
          message_type: string
          payload: Json | null
          session_id: string | null
        }
        Insert: {
          content: string
          created_at?: string
          direction: string
          id?: string
          message_type?: string
          payload?: Json | null
          session_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          direction?: string
          id?: string
          message_type?: string
          payload?: Json | null
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "beta_test_exchanges_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "beta_test_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      beta_test_findings: {
        Row: {
          context: Json | null
          created_at: string
          description: string | null
          id: string
          reported_by: string | null
          resolved_at: string | null
          screenshot_url: string | null
          session_id: string | null
          severity: string
          title: string
          type: string
        }
        Insert: {
          context?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          reported_by?: string | null
          resolved_at?: string | null
          screenshot_url?: string | null
          session_id?: string | null
          severity?: string
          title: string
          type: string
        }
        Update: {
          context?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          reported_by?: string | null
          resolved_at?: string | null
          screenshot_url?: string | null
          session_id?: string | null
          severity?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "beta_test_findings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "beta_test_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      beta_test_sessions: {
        Row: {
          completed_at: string | null
          created_at: string
          duration_ms: number | null
          id: string
          metadata: Json | null
          peer_id: string | null
          peer_name: string
          scenario: string
          started_at: string
          status: string
          summary: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          duration_ms?: number | null
          id?: string
          metadata?: Json | null
          peer_id?: string | null
          peer_name?: string
          scenario: string
          started_at?: string
          status?: string
          summary?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duration_ms?: number | null
          id?: string
          metadata?: Json | null
          peer_id?: string | null
          peer_name?: string
          scenario?: string
          started_at?: string
          status?: string
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "beta_test_sessions_peer_id_fkey"
            columns: ["peer_id"]
            isOneToOne: false
            referencedRelation: "a2a_peers"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          parent_id: string | null
          slug: string
          sort_order: number | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          parent_id?: string | null
          slug: string
          sort_order?: number | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "blog_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "blog_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_comments: {
        Row: {
          author_email: string
          author_name: string
          author_url: string | null
          body: string
          created_at: string
          id: string
          ip_address: string | null
          moderated_at: string | null
          moderated_by: string | null
          parent_id: string | null
          post_id: string
          status: string
          updated_at: string
          user_agent: string | null
        }
        Insert: {
          author_email: string
          author_name: string
          author_url?: string | null
          body: string
          created_at?: string
          id?: string
          ip_address?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          parent_id?: string | null
          post_id: string
          status?: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          author_email?: string
          author_name?: string
          author_url?: string | null
          body?: string
          created_at?: string
          id?: string
          ip_address?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          parent_id?: string | null
          post_id?: string
          status?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blog_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "blog_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_post_categories: {
        Row: {
          category_id: string
          post_id: string
        }
        Insert: {
          category_id: string
          post_id: string
        }
        Update: {
          category_id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_post_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "blog_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_post_categories_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_post_revisions: {
        Row: {
          action: string
          author_id: string | null
          content_json: Json
          edited_by: string | null
          excerpt: string | null
          featured_image: string | null
          featured_image_alt: string | null
          id: string
          is_featured: boolean | null
          meta_json: Json
          post_id: string
          published_at: string | null
          revised_at: string
          revision_no: number
          slug: string
          status: string | null
          title: string
        }
        Insert: {
          action?: string
          author_id?: string | null
          content_json?: Json
          edited_by?: string | null
          excerpt?: string | null
          featured_image?: string | null
          featured_image_alt?: string | null
          id?: string
          is_featured?: boolean | null
          meta_json?: Json
          post_id: string
          published_at?: string | null
          revised_at?: string
          revision_no: number
          slug: string
          status?: string | null
          title: string
        }
        Update: {
          action?: string
          author_id?: string | null
          content_json?: Json
          edited_by?: string | null
          excerpt?: string | null
          featured_image?: string | null
          featured_image_alt?: string | null
          id?: string
          is_featured?: boolean | null
          meta_json?: Json
          post_id?: string
          published_at?: string | null
          revised_at?: string
          revision_no?: number
          slug?: string
          status?: string | null
          title?: string
        }
        Relationships: []
      }
      blog_post_tags: {
        Row: {
          post_id: string
          tag_id: string
        }
        Insert: {
          post_id: string
          tag_id: string
        }
        Update: {
          post_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_post_tags_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_post_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "blog_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author_id: string | null
          content_json: Json | null
          created_at: string
          created_by: string | null
          excerpt: string | null
          featured_image: string | null
          featured_image_alt: string | null
          id: string
          is_featured: boolean | null
          locale: string | null
          meta_json: Json | null
          published_at: string | null
          reading_time_minutes: number | null
          reviewed_at: string | null
          reviewer_id: string | null
          scheduled_at: string | null
          slug: string
          status: Database["public"]["Enums"]["page_status"]
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          author_id?: string | null
          content_json?: Json | null
          created_at?: string
          created_by?: string | null
          excerpt?: string | null
          featured_image?: string | null
          featured_image_alt?: string | null
          id?: string
          is_featured?: boolean | null
          locale?: string | null
          meta_json?: Json | null
          published_at?: string | null
          reading_time_minutes?: number | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          scheduled_at?: string | null
          slug: string
          status?: Database["public"]["Enums"]["page_status"]
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          author_id?: string | null
          content_json?: Json | null
          created_at?: string
          created_by?: string | null
          excerpt?: string | null
          featured_image?: string | null
          featured_image_alt?: string | null
          id?: string
          is_featured?: boolean | null
          locale?: string | null
          meta_json?: Json | null
          published_at?: string | null
          reading_time_minutes?: number | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          scheduled_at?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["page_status"]
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blog_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_tags: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      bom_headers: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          product_id: string
          quantity_produced: number
          routing_notes: string | null
          updated_at: string
          version: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          product_id: string
          quantity_produced?: number
          routing_notes?: string | null
          updated_at?: string
          version?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          product_id?: string
          quantity_produced?: number
          routing_notes?: string | null
          updated_at?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "bom_headers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      bom_lines: {
        Row: {
          bom_id: string
          component_product_id: string
          created_at: string
          id: string
          position: number
          quantity: number
          scrap_pct: number
          unit: string | null
        }
        Insert: {
          bom_id: string
          component_product_id: string
          created_at?: string
          id?: string
          position?: number
          quantity: number
          scrap_pct?: number
          unit?: string | null
        }
        Update: {
          bom_id?: string
          component_product_id?: string
          created_at?: string
          id?: string
          position?: number
          quantity?: number
          scrap_pct?: number
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bom_lines_bom_id_fkey"
            columns: ["bom_id"]
            isOneToOne: false
            referencedRelation: "bom_headers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bom_lines_component_product_id_fkey"
            columns: ["component_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_availability: {
        Row: {
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          is_active: boolean
          service_id: string | null
          start_time: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          day_of_week: number
          end_time: string
          id?: string
          is_active?: boolean
          service_id?: string | null
          start_time: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          is_active?: boolean
          service_id?: string | null
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_availability_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "booking_services"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_blocked_dates: {
        Row: {
          created_at: string
          created_by: string | null
          date: string
          end_time: string | null
          id: string
          is_all_day: boolean
          reason: string | null
          start_time: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          date: string
          end_time?: string | null
          id?: string
          is_all_day?: boolean
          reason?: string | null
          start_time?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date?: string
          end_time?: string | null
          id?: string
          is_all_day?: boolean
          reason?: string | null
          start_time?: string | null
        }
        Relationships: []
      }
      booking_services: {
        Row: {
          color: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          duration_minutes: number
          id: string
          is_active: boolean
          name: string
          price_cents: number | null
          product_id: string | null
          sort_order: number | null
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          name: string
          price_cents?: number | null
          product_id?: string | null
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          name?: string
          price_cents?: number | null
          product_id?: string | null
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_services_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          assigned_employee_id: string | null
          cancelled_at: string | null
          cancelled_reason: string | null
          confirmation_sent_at: string | null
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string | null
          end_time: string
          id: string
          internal_notes: string | null
          metadata: Json | null
          notes: string | null
          partner_id: string | null
          reminder_sent_at: string | null
          service_id: string | null
          start_time: string
          status: string
          updated_at: string
        }
        Insert: {
          assigned_employee_id?: string | null
          cancelled_at?: string | null
          cancelled_reason?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          customer_email: string
          customer_name: string
          customer_phone?: string | null
          end_time: string
          id?: string
          internal_notes?: string | null
          metadata?: Json | null
          notes?: string | null
          partner_id?: string | null
          reminder_sent_at?: string | null
          service_id?: string | null
          start_time: string
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_employee_id?: string | null
          cancelled_at?: string | null
          cancelled_reason?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string | null
          end_time?: string
          id?: string
          internal_notes?: string | null
          metadata?: Json | null
          notes?: string | null
          partner_id?: string | null
          reminder_sent_at?: string | null
          service_id?: string | null
          start_time?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_assigned_employee_id_fkey"
            columns: ["assigned_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "booking_services"
            referencedColumns: ["id"]
          },
        ]
      }
      bootstrap_runs: {
        Row: {
          config_hash: string | null
          created_at: string
          duration_ms: number | null
          errors: Json
          id: string
          module_id: string
          seeded_automations: number
          seeded_skills: number
          status: string
          triggered_by: string | null
        }
        Insert: {
          config_hash?: string | null
          created_at?: string
          duration_ms?: number | null
          errors?: Json
          id?: string
          module_id: string
          seeded_automations?: number
          seeded_skills?: number
          status: string
          triggered_by?: string | null
        }
        Update: {
          config_hash?: string | null
          created_at?: string
          duration_ms?: number | null
          errors?: Json
          id?: string
          module_id?: string
          seeded_automations?: number
          seeded_skills?: number
          status?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
      budgets: {
        Row: {
          account_code: string
          amount_cents: number
          created_at: string
          created_by: string | null
          currency: string
          fiscal_year: number
          id: string
          notes: string | null
          period_month: number | null
          updated_at: string
        }
        Insert: {
          account_code: string
          amount_cents: number
          created_at?: string
          created_by?: string | null
          currency?: string
          fiscal_year: number
          id?: string
          notes?: string | null
          period_month?: number | null
          updated_at?: string
        }
        Update: {
          account_code?: string
          amount_cents?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          fiscal_year?: number
          id?: string
          notes?: string | null
          period_month?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      business_holidays: {
        Row: {
          day: string
          name: string | null
        }
        Insert: {
          day: string
          name?: string | null
        }
        Update: {
          day?: string
          name?: string | null
        }
        Relationships: []
      }
      business_hours: {
        Row: {
          close_time: string
          created_at: string
          id: string
          is_open: boolean
          open_time: string
          weekday: number
        }
        Insert: {
          close_time: string
          created_at?: string
          id?: string
          is_open?: boolean
          open_time: string
          weekday: number
        }
        Update: {
          close_time?: string
          created_at?: string
          id?: string
          is_open?: boolean
          open_time?: string
          weekday?: number
        }
        Relationships: []
      }
      calendar_events: {
        Row: {
          all_day: boolean
          attendees: Json | null
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          id: string
          location: string | null
          related_entity_id: string | null
          related_entity_type: string | null
          reminder_minutes: number | null
          reminder_sent_at: string | null
          starts_at: string
          title: string
          updated_at: string
          visibility: string
        }
        Insert: {
          all_day?: boolean
          attendees?: Json | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          location?: string | null
          related_entity_id?: string | null
          related_entity_type?: string | null
          reminder_minutes?: number | null
          reminder_sent_at?: string | null
          starts_at: string
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          all_day?: boolean
          attendees?: Json | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          location?: string | null
          related_entity_id?: string | null
          related_entity_type?: string | null
          reminder_minutes?: number | null
          reminder_sent_at?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      candidate_assessments: {
        Row: {
          application_id: string
          assigned_at: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          id: string
          kind: string
          max_score: number | null
          name: string
          notes: string | null
          passed: boolean | null
          provider: string | null
          score: number | null
          updated_at: string
          url: string | null
        }
        Insert: {
          application_id: string
          assigned_at?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          kind?: string
          max_score?: number | null
          name: string
          notes?: string | null
          passed?: boolean | null
          provider?: string | null
          score?: number | null
          updated_at?: string
          url?: string | null
        }
        Update: {
          application_id?: string
          assigned_at?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          kind?: string
          max_score?: number | null
          name?: string
          notes?: string | null
          passed?: boolean | null
          provider?: string | null
          score?: number | null
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "candidate_assessments_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_notes: {
        Row: {
          application_id: string
          author_id: string | null
          body: string
          created_at: string
          id: string
          rating: number | null
        }
        Insert: {
          application_id: string
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          rating?: number | null
        }
        Update: {
          application_id?: string
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          rating?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "candidate_notes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      canned_responses: {
        Row: {
          body_md: string
          category: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          shortcut: string | null
          title: string
          updated_at: string
          usage_count: number
        }
        Insert: {
          body_md: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          shortcut?: string | null
          title: string
          updated_at?: string
          usage_count?: number
        }
        Update: {
          body_md?: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          shortcut?: string | null
          title?: string
          updated_at?: string
          usage_count?: number
        }
        Relationships: []
      }
      carriers: {
        Row: {
          api_credentials_secret_ref: string | null
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          priority: number
          tracking_url_template: string | null
          transit_days_max: number
          transit_days_min: number
        }
        Insert: {
          api_credentials_secret_ref?: string | null
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          priority?: number
          tracking_url_template?: string | null
          transit_days_max?: number
          transit_days_min?: number
        }
        Update: {
          api_credentials_secret_ref?: string | null
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          priority?: number
          tracking_url_template?: string | null
          transit_days_max?: number
          transit_days_min?: number
        }
        Relationships: []
      }
      certifications: {
        Row: {
          certificate_number: string | null
          created_at: string
          document_url: string | null
          employee_id: string
          expires_at: string | null
          id: string
          issued_date: string | null
          issuer: string | null
          name: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          certificate_number?: string | null
          created_at?: string
          document_url?: string | null
          employee_id: string
          expires_at?: string | null
          id?: string
          issued_date?: string | null
          issuer?: string | null
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          certificate_number?: string | null
          created_at?: string
          document_url?: string | null
          employee_id?: string
          expires_at?: string | null
          id?: string
          issued_date?: string | null
          issuer?: string | null
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "certifications_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      chart_of_accounts: {
        Row: {
          account_category: string
          account_code: string
          account_name: string
          account_type: string
          created_at: string
          id: string
          is_active: boolean
          locale: string
          normal_balance: string
          partner_ledger_role: string | null
          updated_at: string
        }
        Insert: {
          account_category: string
          account_code: string
          account_name: string
          account_type: string
          created_at?: string
          id?: string
          is_active?: boolean
          locale?: string
          normal_balance: string
          partner_ledger_role?: string | null
          updated_at?: string
        }
        Update: {
          account_category?: string
          account_code?: string
          account_name?: string
          account_type?: string
          created_at?: string
          id?: string
          is_active?: boolean
          locale?: string
          normal_balance?: string
          partner_ledger_role?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      chat_conversations: {
        Row: {
          assigned_agent_id: string | null
          channel: string
          channel_thread_id: string | null
          contact_id: string | null
          contact_phone: string | null
          conversation_status: string | null
          created_at: string
          customer_email: string | null
          customer_name: string | null
          escalated_at: string | null
          escalation_reason: string | null
          id: string
          lead_id: string | null
          priority: string | null
          scope: string
          sentiment_score: number | null
          session_id: string | null
          title: string | null
          updated_at: string
          user_id: string | null
          visitor_profile: Json | null
        }
        Insert: {
          assigned_agent_id?: string | null
          channel?: string
          channel_thread_id?: string | null
          contact_id?: string | null
          contact_phone?: string | null
          conversation_status?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          escalated_at?: string | null
          escalation_reason?: string | null
          id?: string
          lead_id?: string | null
          priority?: string | null
          scope?: string
          sentiment_score?: number | null
          session_id?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string | null
          visitor_profile?: Json | null
        }
        Update: {
          assigned_agent_id?: string | null
          channel?: string
          channel_thread_id?: string | null
          contact_id?: string | null
          contact_phone?: string | null
          conversation_status?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          escalated_at?: string | null
          escalation_reason?: string | null
          id?: string
          lead_id?: string | null
          priority?: string | null
          scope?: string
          sentiment_score?: number | null
          session_id?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string | null
          visitor_profile?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_conversations_assigned_agent_id_fkey"
            columns: ["assigned_agent_id"]
            isOneToOne: false
            referencedRelation: "support_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_conversations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_feedback: {
        Row: {
          ai_response: string | null
          context_kb_articles: string[] | null
          context_pages: string[] | null
          conversation_id: string | null
          created_at: string
          id: string
          message_id: string | null
          rating: string
          session_id: string | null
          user_id: string | null
          user_question: string | null
        }
        Insert: {
          ai_response?: string | null
          context_kb_articles?: string[] | null
          context_pages?: string[] | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          rating: string
          session_id?: string | null
          user_id?: string | null
          user_question?: string | null
        }
        Update: {
          ai_response?: string | null
          context_kb_articles?: string[] | null
          context_pages?: string[] | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          rating?: string
          session_id?: string | null
          user_id?: string | null
          user_question?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_feedback_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_feedback_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          action_payload: Json | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          metadata: Json | null
          role: string
          source: string
        }
        Insert: {
          action_payload?: Json | null
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          role: string
          source?: string
        }
        Update: {
          action_payload?: Json | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          role?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          account_owner: string | null
          address: string | null
          annual_revenue_cents: number | null
          country: string | null
          created_at: string
          created_by: string | null
          credit_limit_cents: number | null
          customer_facts: Json
          customer_since: string | null
          domain: string | null
          employee_count: number | null
          enriched_at: string | null
          fit_analysis: Json | null
          fit_analyzed_at: string | null
          fit_score: number | null
          id: string
          industry: string | null
          lifecycle_stage: Database["public"]["Enums"]["company_lifecycle_stage"]
          name: string
          notes: string | null
          org_number: string | null
          parent_company_id: string | null
          phone: string | null
          size: string | null
          tags: string[] | null
          updated_at: string
          vat_number: string | null
          web_raw: Json | null
          web_summary: string | null
          website: string | null
        }
        Insert: {
          account_owner?: string | null
          address?: string | null
          annual_revenue_cents?: number | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          credit_limit_cents?: number | null
          customer_facts?: Json
          customer_since?: string | null
          domain?: string | null
          employee_count?: number | null
          enriched_at?: string | null
          fit_analysis?: Json | null
          fit_analyzed_at?: string | null
          fit_score?: number | null
          id?: string
          industry?: string | null
          lifecycle_stage?: Database["public"]["Enums"]["company_lifecycle_stage"]
          name: string
          notes?: string | null
          org_number?: string | null
          parent_company_id?: string | null
          phone?: string | null
          size?: string | null
          tags?: string[] | null
          updated_at?: string
          vat_number?: string | null
          web_raw?: Json | null
          web_summary?: string | null
          website?: string | null
        }
        Update: {
          account_owner?: string | null
          address?: string | null
          annual_revenue_cents?: number | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          credit_limit_cents?: number | null
          customer_facts?: Json
          customer_since?: string | null
          domain?: string | null
          employee_count?: number | null
          enriched_at?: string | null
          fit_analysis?: Json | null
          fit_analyzed_at?: string | null
          fit_score?: number | null
          id?: string
          industry?: string | null
          lifecycle_stage?: Database["public"]["Enums"]["company_lifecycle_stage"]
          name?: string
          notes?: string | null
          org_number?: string | null
          parent_company_id?: string | null
          phone?: string | null
          size?: string | null
          tags?: string[] | null
          updated_at?: string
          vat_number?: string | null
          web_raw?: Json | null
          web_summary?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companies_parent_company_id_fkey"
            columns: ["parent_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_contacts: {
        Row: {
          auth_user_id: string | null
          company_id: string
          company_role: string
          contact_email: string | null
          created_at: string
          created_by: string | null
          id: string
          status: string
          updated_at: string
          visibility_scope: string
        }
        Insert: {
          auth_user_id?: string | null
          company_id: string
          company_role?: string
          contact_email?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          status?: string
          updated_at?: string
          visibility_scope?: string
        }
        Update: {
          auth_user_id?: string | null
          company_id?: string
          company_role?: string
          contact_email?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          status?: string
          updated_at?: string
          visibility_scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_assignments: {
        Row: {
          allocation_pct: number
          client_name: string
          company_id: string | null
          consultant_id: string
          contract_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          end_date: string | null
          hourly_rate_cents: number | null
          id: string
          notes: string | null
          project_id: string | null
          role_title: string | null
          sow_url: string | null
          start_date: string
          status: string
          updated_at: string
        }
        Insert: {
          allocation_pct?: number
          client_name: string
          company_id?: string | null
          consultant_id: string
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          end_date?: string | null
          hourly_rate_cents?: number | null
          id?: string
          notes?: string | null
          project_id?: string | null
          role_title?: string | null
          sow_url?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Update: {
          allocation_pct?: number
          client_name?: string
          company_id?: string | null
          consultant_id?: string
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          end_date?: string | null
          hourly_rate_cents?: number | null
          id?: string
          notes?: string | null
          project_id?: string | null
          role_title?: string | null
          sow_url?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_assignments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_assignments_consultant_id_fkey"
            columns: ["consultant_id"]
            isOneToOne: false
            referencedRelation: "consultant_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_assignments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_checkin_log: {
        Row: {
          created_at: string
          fields_updated: Json
          id: string
          last_user_message: string | null
          profile_id: string
          source: string
        }
        Insert: {
          created_at?: string
          fields_updated?: Json
          id?: string
          last_user_message?: string | null
          profile_id: string
          source?: string
        }
        Update: {
          created_at?: string
          fields_updated?: Json
          id?: string
          last_user_message?: string | null
          profile_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_checkin_log_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "consultant_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_profiles: {
        Row: {
          availability: string | null
          avatar_url: string | null
          bio: string | null
          certifications: string[] | null
          created_at: string
          created_by: string | null
          currency: string
          education: Json | null
          email: string | null
          embedded_at: string | null
          embedding: string | null
          embedding_model: string | null
          embedding_status: string
          experience_json: Json | null
          experience_years: number | null
          hourly_rate_cents: number | null
          id: string
          is_active: boolean
          languages: string[] | null
          linkedin_url: string | null
          name: string
          phone: string | null
          portfolio_url: string | null
          search_tsv: unknown
          skills: string[]
          summary: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          availability?: string | null
          avatar_url?: string | null
          bio?: string | null
          certifications?: string[] | null
          created_at?: string
          created_by?: string | null
          currency?: string
          education?: Json | null
          email?: string | null
          embedded_at?: string | null
          embedding?: string | null
          embedding_model?: string | null
          embedding_status?: string
          experience_json?: Json | null
          experience_years?: number | null
          hourly_rate_cents?: number | null
          id?: string
          is_active?: boolean
          languages?: string[] | null
          linkedin_url?: string | null
          name: string
          phone?: string | null
          portfolio_url?: string | null
          search_tsv?: unknown
          skills?: string[]
          summary?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          availability?: string | null
          avatar_url?: string | null
          bio?: string | null
          certifications?: string[] | null
          created_at?: string
          created_by?: string | null
          currency?: string
          education?: Json | null
          email?: string | null
          embedded_at?: string | null
          embedding?: string | null
          embedding_model?: string | null
          embedding_status?: string
          experience_json?: Json | null
          experience_years?: number | null
          hourly_rate_cents?: number | null
          id?: string
          is_active?: boolean
          languages?: string[] | null
          linkedin_url?: string | null
          name?: string
          phone?: string | null
          portfolio_url?: string | null
          search_tsv?: unknown
          skills?: string[]
          summary?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      consultant_skill_rates: {
        Row: {
          consultant_id: string
          created_at: string
          currency: string
          hourly_rate_cents: number
          id: string
          level: string | null
          skill: string
          updated_at: string
        }
        Insert: {
          consultant_id: string
          created_at?: string
          currency?: string
          hourly_rate_cents: number
          id?: string
          level?: string | null
          skill: string
          updated_at?: string
        }
        Update: {
          consultant_id?: string
          created_at?: string
          currency?: string
          hourly_rate_cents?: number
          id?: string
          level?: string | null
          skill?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_skill_rates_consultant_id_fkey"
            columns: ["consultant_id"]
            isOneToOne: false
            referencedRelation: "consultant_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_consents: {
        Row: {
          actor: string | null
          consent_type: string
          created_at: string
          email: string
          id: string
          note: string | null
          occurred_at: string
          source: string | null
          status: string
        }
        Insert: {
          actor?: string | null
          consent_type?: string
          created_at?: string
          email: string
          id?: string
          note?: string | null
          occurred_at?: string
          source?: string | null
          status: string
        }
        Update: {
          actor?: string | null
          consent_type?: string
          created_at?: string
          email?: string
          id?: string
          note?: string | null
          occurred_at?: string
          source?: string | null
          status?: string
        }
        Relationships: []
      }
      content_proposals: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          channel_variants: Json | null
          created_at: string
          created_by: string | null
          featured_image: string | null
          grounding_sources: Json | null
          id: string
          pillar_content: string | null
          published_channels: string[] | null
          scheduled_for: string | null
          source_research: Json | null
          status: string
          topic: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          channel_variants?: Json | null
          created_at?: string
          created_by?: string | null
          featured_image?: string | null
          grounding_sources?: Json | null
          id?: string
          pillar_content?: string | null
          published_channels?: string[] | null
          scheduled_for?: string | null
          source_research?: Json | null
          status?: string
          topic: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          channel_variants?: Json | null
          created_at?: string
          created_by?: string | null
          featured_image?: string | null
          grounding_sources?: Json | null
          id?: string
          pillar_content?: string | null
          published_channels?: string[] | null
          scheduled_for?: string | null
          source_research?: Json | null
          status?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      content_research: {
        Row: {
          ai_provider: string | null
          brief: Json | null
          chosen_angle: string | null
          chosen_at: string | null
          chosen_hooks: string[] | null
          created_at: string
          created_by: string | null
          id: string
          industry: string | null
          rejected_angles: string[] | null
          research_data: Json
          target_audience: string | null
          target_channels: string[] | null
          topic: string
          updated_at: string
        }
        Insert: {
          ai_provider?: string | null
          brief?: Json | null
          chosen_angle?: string | null
          chosen_at?: string | null
          chosen_hooks?: string[] | null
          created_at?: string
          created_by?: string | null
          id?: string
          industry?: string | null
          rejected_angles?: string[] | null
          research_data: Json
          target_audience?: string | null
          target_channels?: string[] | null
          topic: string
          updated_at?: string
        }
        Update: {
          ai_provider?: string | null
          brief?: Json | null
          chosen_angle?: string | null
          chosen_at?: string | null
          chosen_hooks?: string[] | null
          created_at?: string
          created_by?: string | null
          id?: string
          industry?: string | null
          rejected_angles?: string[] | null
          research_data?: Json
          target_audience?: string | null
          target_channels?: string[] | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      contract_documents: {
        Row: {
          body_markdown: string | null
          contract_id: string
          created_at: string
          file_name: string | null
          file_type: string | null
          file_url: string | null
          id: string
          kind: string
          label: string | null
          sort_order: number
          template_id: string | null
          title: string | null
          uploaded_by: string | null
          version: number
        }
        Insert: {
          body_markdown?: string | null
          contract_id: string
          created_at?: string
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          kind?: string
          label?: string | null
          sort_order?: number
          template_id?: string | null
          title?: string | null
          uploaded_by?: string | null
          version?: number
        }
        Update: {
          body_markdown?: string | null
          contract_id?: string
          created_at?: string
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          kind?: string
          label?: string | null
          sort_order?: number
          template_id?: string | null
          title?: string | null
          uploaded_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_documents_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_invoice_reminders: {
        Row: {
          channel: string
          contract_id: string | null
          id: string
          invoice_id: string
          metadata: Json
          offset_days: number
          recipient: string | null
          sent_at: string
          status: string
          triggered_by: string
        }
        Insert: {
          channel?: string
          contract_id?: string | null
          id?: string
          invoice_id: string
          metadata?: Json
          offset_days: number
          recipient?: string | null
          sent_at?: string
          status?: string
          triggered_by?: string
        }
        Update: {
          channel?: string
          contract_id?: string | null
          id?: string
          invoice_id?: string
          metadata?: Json
          offset_days?: number
          recipient?: string | null
          sent_at?: string
          status?: string
          triggered_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_invoice_reminders_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_invoice_reminders_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_obligations: {
        Row: {
          contract_id: string
          created_at: string
          created_by: string | null
          description: string
          due_date: string | null
          id: string
          met_at: string | null
          met_by: string | null
          notes: string | null
          responsible: string | null
          status: string
          updated_at: string
        }
        Insert: {
          contract_id: string
          created_at?: string
          created_by?: string | null
          description: string
          due_date?: string | null
          id?: string
          met_at?: string | null
          met_by?: string | null
          notes?: string | null
          responsible?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string | null
          id?: string
          met_at?: string | null
          met_by?: string | null
          notes?: string | null
          responsible?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_obligations_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_signatures: {
        Row: {
          action: string
          comment: string | null
          content_hash: string | null
          contract_id: string
          created_at: string
          id: string
          ip_address: string | null
          signature_data: string | null
          signature_image: string | null
          signer_email: string | null
          signer_name: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          comment?: string | null
          content_hash?: string | null
          contract_id: string
          created_at?: string
          id?: string
          ip_address?: string | null
          signature_data?: string | null
          signature_image?: string | null
          signer_email?: string | null
          signer_name?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          comment?: string | null
          content_hash?: string | null
          contract_id?: string
          created_at?: string
          id?: string
          ip_address?: string | null
          signature_data?: string | null
          signature_image?: string | null
          signer_email?: string | null
          signer_name?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_signatures_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_templates: {
        Row: {
          attached_template_ids: string[]
          body_markdown: string
          contract_type: Database["public"]["Enums"]["contract_type"]
          created_at: string
          created_by: string | null
          default_currency: string
          default_renewal_notice_days: number | null
          default_renewal_type: Database["public"]["Enums"]["renewal_type"]
          default_value_cents: number | null
          description: string | null
          id: string
          is_active: boolean
          is_default: boolean
          is_public: boolean
          language: string
          name: string
          product_ids: string[]
          updated_at: string
        }
        Insert: {
          attached_template_ids?: string[]
          body_markdown: string
          contract_type?: Database["public"]["Enums"]["contract_type"]
          created_at?: string
          created_by?: string | null
          default_currency?: string
          default_renewal_notice_days?: number | null
          default_renewal_type?: Database["public"]["Enums"]["renewal_type"]
          default_value_cents?: number | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          is_public?: boolean
          language?: string
          name: string
          product_ids?: string[]
          updated_at?: string
        }
        Update: {
          attached_template_ids?: string[]
          body_markdown?: string
          contract_type?: Database["public"]["Enums"]["contract_type"]
          created_at?: string
          created_by?: string | null
          default_currency?: string
          default_renewal_notice_days?: number | null
          default_renewal_type?: Database["public"]["Enums"]["renewal_type"]
          default_value_cents?: number | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          is_public?: boolean
          language?: string
          name?: string
          product_ids?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      contract_versions: {
        Row: {
          contract_id: string
          created_at: string
          created_by: string | null
          id: string
          reason: string | null
          snapshot: Json
          version_number: number
        }
        Insert: {
          contract_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string | null
          snapshot: Json
          version_number: number
        }
        Update: {
          contract_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string | null
          snapshot?: Json
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_versions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          accept_token: string | null
          billing_amount_cents: number | null
          billing_due_in_days: number
          billing_enabled: boolean
          billing_interval: string | null
          billing_interval_count: number
          billing_last_invoice_id: string | null
          billing_next_date: string | null
          billing_reminder_offsets: number[]
          billing_reminders_enabled: boolean
          billing_tax_rate: number
          body_markdown: string | null
          body_updated_at: string | null
          company_id: string | null
          contract_number: string | null
          contract_type: Database["public"]["Enums"]["contract_type"]
          counterparty_email: string | null
          counterparty_name: string
          created_at: string
          created_by: string | null
          currency: string
          deal_id: string | null
          end_date: string | null
          file_url: string | null
          id: string
          line_items: Json | null
          notes: string | null
          partner_id: string | null
          quote_id: string | null
          renewal_notice_days: number | null
          renewal_type: Database["public"]["Enums"]["renewal_type"]
          sent_at: string | null
          signed_at: string | null
          signer_email: string | null
          signer_ip: string | null
          signer_name: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["contract_status"]
          template_id: string | null
          terminated_at: string | null
          title: string
          updated_at: string
          value_cents: number | null
          version: number
          viewed_at: string | null
        }
        Insert: {
          accept_token?: string | null
          billing_amount_cents?: number | null
          billing_due_in_days?: number
          billing_enabled?: boolean
          billing_interval?: string | null
          billing_interval_count?: number
          billing_last_invoice_id?: string | null
          billing_next_date?: string | null
          billing_reminder_offsets?: number[]
          billing_reminders_enabled?: boolean
          billing_tax_rate?: number
          body_markdown?: string | null
          body_updated_at?: string | null
          company_id?: string | null
          contract_number?: string | null
          contract_type?: Database["public"]["Enums"]["contract_type"]
          counterparty_email?: string | null
          counterparty_name: string
          created_at?: string
          created_by?: string | null
          currency?: string
          deal_id?: string | null
          end_date?: string | null
          file_url?: string | null
          id?: string
          line_items?: Json | null
          notes?: string | null
          partner_id?: string | null
          quote_id?: string | null
          renewal_notice_days?: number | null
          renewal_type?: Database["public"]["Enums"]["renewal_type"]
          sent_at?: string | null
          signed_at?: string | null
          signer_email?: string | null
          signer_ip?: string | null
          signer_name?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          template_id?: string | null
          terminated_at?: string | null
          title: string
          updated_at?: string
          value_cents?: number | null
          version?: number
          viewed_at?: string | null
        }
        Update: {
          accept_token?: string | null
          billing_amount_cents?: number | null
          billing_due_in_days?: number
          billing_enabled?: boolean
          billing_interval?: string | null
          billing_interval_count?: number
          billing_last_invoice_id?: string | null
          billing_next_date?: string | null
          billing_reminder_offsets?: number[]
          billing_reminders_enabled?: boolean
          billing_tax_rate?: number
          body_markdown?: string | null
          body_updated_at?: string | null
          company_id?: string | null
          contract_number?: string | null
          contract_type?: Database["public"]["Enums"]["contract_type"]
          counterparty_email?: string | null
          counterparty_name?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          deal_id?: string | null
          end_date?: string | null
          file_url?: string | null
          id?: string
          line_items?: Json | null
          notes?: string | null
          partner_id?: string | null
          quote_id?: string | null
          renewal_notice_days?: number | null
          renewal_type?: Database["public"]["Enums"]["renewal_type"]
          sent_at?: string | null
          signed_at?: string | null
          signer_email?: string | null
          signer_ip?: string | null
          signer_name?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          template_id?: string | null
          terminated_at?: string | null
          title?: string
          updated_at?: string
          value_cents?: number | null
          version?: number
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "contract_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      cowork_messages: {
        Row: {
          author_name: string
          author_type: string
          content: string
          created_at: string
          created_by: string | null
          id: string
          metadata: Json | null
        }
        Insert: {
          author_name?: string
          author_type?: string
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          metadata?: Json | null
        }
        Update: {
          author_name?: string
          author_type?: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          metadata?: Json | null
        }
        Relationships: []
      }
      crm_tasks: {
        Row: {
          assigned_to: string | null
          activity_type: string
          completed_at: string | null
          completion_note: string | null
          created_at: string
          created_by: string | null
          deal_id: string | null
          description: string | null
          due_date: string | null
          id: string
          lead_id: string | null
          priority: string
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          activity_type?: string
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          lead_id?: string | null
          priority?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          activity_type?: string
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          lead_id?: string | null
          priority?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_tasks_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      currencies: {
        Row: {
          code: string
          created_at: string
          decimals: number
          enabled: boolean
          is_base: boolean
          name: string
          symbol: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          decimals?: number
          enabled?: boolean
          is_base?: boolean
          name: string
          symbol?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          decimals?: number
          enabled?: boolean
          is_base?: boolean
          name?: string
          symbol?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_addresses: {
        Row: {
          address_line1: string
          address_line2: string | null
          city: string
          country: string
          created_at: string
          full_name: string
          id: string
          is_default: boolean
          label: string
          phone: string | null
          postal_code: string
          state: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          address_line1: string
          address_line2?: string | null
          city: string
          country?: string
          created_at?: string
          full_name: string
          id?: string
          is_default?: boolean
          label?: string
          phone?: string | null
          postal_code: string
          state?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address_line1?: string
          address_line2?: string | null
          city?: string
          country?: string
          created_at?: string
          full_name?: string
          id?: string
          is_default?: boolean
          label?: string
          phone?: string | null
          postal_code?: string
          state?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      data_retention_runs: {
        Row: {
          activities_removed: number
          contacts_removed: number
          dry_run: boolean
          id: string
          policy: string
          ran_at: string
          window_months: number
        }
        Insert: {
          activities_removed?: number
          contacts_removed?: number
          dry_run: boolean
          id?: string
          policy: string
          ran_at?: string
          window_months: number
        }
        Update: {
          activities_removed?: number
          contacts_removed?: number
          dry_run?: boolean
          id?: string
          policy?: string
          ran_at?: string
          window_months?: number
        }
        Relationships: []
      }
      deal_activities: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          deal_id: string
          description: string | null
          id: string
          metadata: Json | null
          scheduled_at: string | null
          title: string | null
          type: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          deal_id: string
          description?: string | null
          id?: string
          metadata?: Json | null
          scheduled_at?: string | null
          title?: string | null
          type: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          scheduled_at?: string | null
          title?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_activities_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          deal_id: string
          field: string
          id: string
          new_value: string | null
          old_value: string | null
          reason: string | null
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          deal_id: string
          field: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          reason?: string | null
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          deal_id?: string
          field?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deal_history_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_team_members: {
        Row: {
          created_at: string
          role: string
          team_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          role?: string
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "deal_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_teams: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      deal_templates: {
        Row: {
          created_at: string
          created_by: string | null
          default_currency: string
          default_notes: string | null
          default_product_id: string | null
          default_stage: string | null
          default_stage_id: string | null
          default_team_id: string | null
          default_value_cents: number
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          default_currency?: string
          default_notes?: string | null
          default_product_id?: string | null
          default_stage?: string | null
          default_stage_id?: string | null
          default_team_id?: string | null
          default_value_cents?: number
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          default_currency?: string
          default_notes?: string | null
          default_product_id?: string | null
          default_stage?: string | null
          default_stage_id?: string | null
          default_team_id?: string | null
          default_value_cents?: number
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_templates_default_team_id_fkey"
            columns: ["default_team_id"]
            isOneToOne: false
            referencedRelation: "deal_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string | null
          currency: string
          expected_close: string | null
          id: string
          lead_id: string
          line_items: Json
          lost_note: string | null
          lost_reason: string | null
          notes: string | null
          owner_id: string | null
          partner_id: string | null
          product_id: string | null
          stage: Database["public"]["Enums"]["deal_stage"]
          stage_id: string | null
          team_id: string | null
          term_months: number | null
          updated_at: string
          value_cents: number
          value_quote_id: string | null
          value_source: string
        }
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          expected_close?: string | null
          id?: string
          lead_id: string
          line_items?: Json
          lost_note?: string | null
          lost_reason?: string | null
          notes?: string | null
          owner_id?: string | null
          partner_id?: string | null
          product_id?: string | null
          stage?: Database["public"]["Enums"]["deal_stage"]
          stage_id?: string | null
          team_id?: string | null
          term_months?: number | null
          updated_at?: string
          value_cents?: number
          value_quote_id?: string | null
          value_source?: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          expected_close?: string | null
          id?: string
          lead_id?: string
          line_items?: Json
          lost_note?: string | null
          lost_reason?: string | null
          notes?: string | null
          owner_id?: string | null
          partner_id?: string | null
          product_id?: string | null
          stage?: Database["public"]["Enums"]["deal_stage"]
          stage_id?: string | null
          team_id?: string | null
          term_months?: number | null
          updated_at?: string
          value_cents?: number
          value_quote_id?: string | null
          value_source?: string
        }
        Relationships: [
          {
            foreignKeyName: "deals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "deal_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_run_items: {
        Row: {
          created_at: string
          id: number
          row_id: string
          run_id: string
          table_name: string
        }
        Insert: {
          created_at?: string
          id?: number
          row_id: string
          run_id: string
          table_name: string
        }
        Update: {
          created_at?: string
          id?: number
          row_id?: string
          run_id?: string
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_run_items_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "demo_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_runs: {
        Row: {
          created_at: string
          created_by: string | null
          error: string | null
          finished_at: string | null
          id: string
          module: string
          notes: string | null
          result: Json | null
          scenario: string
          status: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          error?: string | null
          finished_at?: string | null
          id?: string
          module: string
          notes?: string | null
          result?: Json | null
          scenario?: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          error?: string | null
          finished_at?: string | null
          id?: string
          module?: string
          notes?: string | null
          result?: Json | null
          scenario?: string
          status?: string
        }
        Relationships: []
      }
      depreciation_entries: {
        Row: {
          amount_cents: number
          asset_id: string
          created_at: string
          id: string
          is_manual: boolean
          journal_entry_id: string | null
          notes: string | null
          period_date: string
          units: number | null
        }
        Insert: {
          amount_cents: number
          asset_id: string
          created_at?: string
          id?: string
          is_manual?: boolean
          journal_entry_id?: string | null
          notes?: string | null
          period_date: string
          units?: number | null
        }
        Update: {
          amount_cents?: number
          asset_id?: string
          created_at?: string
          id?: string
          is_manual?: boolean
          journal_entry_id?: string | null
          notes?: string | null
          period_date?: string
          units?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "depreciation_entries_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "fixed_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      disciplinary_actions: {
        Row: {
          acknowledged_at: string | null
          action_type: string
          created_at: string
          description: string | null
          employee_id: string
          follow_up_date: string | null
          id: string
          issued_at: string
          issued_by: string | null
          reason: string
          resolution: string | null
          resolved_at: string | null
          severity: number
          status: string
          updated_at: string
        }
        Insert: {
          acknowledged_at?: string | null
          action_type: string
          created_at?: string
          description?: string | null
          employee_id: string
          follow_up_date?: string | null
          id?: string
          issued_at?: string
          issued_by?: string | null
          reason: string
          resolution?: string | null
          resolved_at?: string | null
          severity?: number
          status?: string
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          action_type?: string
          created_at?: string
          description?: string | null
          employee_id?: string
          follow_up_date?: string | null
          id?: string
          issued_at?: string
          issued_by?: string | null
          reason?: string
          resolution?: string | null
          resolved_at?: string | null
          severity?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "disciplinary_actions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      discount_codes: {
        Row: {
          active: boolean
          code: string
          created_at: string
          currency: string | null
          id: string
          max_uses: number | null
          min_order_cents: number | null
          type: string
          updated_at: string
          use_count: number
          valid_from: string | null
          valid_until: string | null
          value: number
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          currency?: string | null
          id?: string
          max_uses?: number | null
          min_order_cents?: number | null
          type?: string
          updated_at?: string
          use_count?: number
          valid_from?: string | null
          valid_until?: string | null
          value: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          currency?: string | null
          id?: string
          max_uses?: number | null
          min_order_cents?: number | null
          type?: string
          updated_at?: string
          use_count?: number
          valid_from?: string | null
          valid_until?: string | null
          value?: number
        }
        Relationships: []
      }
      docs_page_versions: {
        Row: {
          category: string | null
          content: string
          created_at: string
          docs_page_id: string
          edited_by: string | null
          frontmatter: Json
          id: string
          slug: string | null
          title: string
          version_no: number
        }
        Insert: {
          category?: string | null
          content?: string
          created_at?: string
          docs_page_id: string
          edited_by?: string | null
          frontmatter?: Json
          id?: string
          slug?: string | null
          title?: string
          version_no: number
        }
        Update: {
          category?: string | null
          content?: string
          created_at?: string
          docs_page_id?: string
          edited_by?: string | null
          frontmatter?: Json
          id?: string
          slug?: string | null
          title?: string
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "docs_page_versions_docs_page_id_fkey"
            columns: ["docs_page_id"]
            isOneToOne: false
            referencedRelation: "docs_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      docs_pages: {
        Row: {
          category: string
          content: string
          created_at: string
          file_path: string | null
          frontmatter: Json
          id: string
          is_published: boolean
          repo_name: string | null
          repo_owner: string | null
          sha: string
          slug: string
          sort_order: number
          source: string
          synced_at: string
          title: string
          updated_at: string
        }
        Insert: {
          category?: string
          content?: string
          created_at?: string
          file_path?: string | null
          frontmatter?: Json
          id?: string
          is_published?: boolean
          repo_name?: string | null
          repo_owner?: string | null
          sha?: string
          slug?: string
          sort_order?: number
          source?: string
          synced_at?: string
          title?: string
          updated_at?: string
        }
        Update: {
          category?: string
          content?: string
          created_at?: string
          file_path?: string | null
          frontmatter?: Json
          id?: string
          is_published?: boolean
          repo_name?: string | null
          repo_owner?: string | null
          sha?: string
          slug?: string
          sort_order?: number
          source?: string
          synced_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      document_counters: {
        Row: {
          kind: string
          last_value: number
          updated_at: string
        }
        Insert: {
          kind: string
          last_value?: number
          updated_at?: string
        }
        Update: {
          kind?: string
          last_value?: number
          updated_at?: string
        }
        Relationships: []
      }
      document_number_counters: {
        Row: {
          kind: string
          last_value: number
          prefix: string
          updated_at: string
        }
        Insert: {
          kind: string
          last_value?: number
          prefix: string
          updated_at?: string
        }
        Update: {
          kind?: string
          last_value?: number
          prefix?: string
          updated_at?: string
        }
        Relationships: []
      }
      document_share_links: {
        Row: {
          access_count: number
          created_at: string
          created_by: string | null
          document_id: string
          expires_at: string | null
          id: string
          last_accessed_at: string | null
          permissions: string
          revoked_at: string | null
          token: string
        }
        Insert: {
          access_count?: number
          created_at?: string
          created_by?: string | null
          document_id: string
          expires_at?: string | null
          id?: string
          last_accessed_at?: string | null
          permissions?: string
          revoked_at?: string | null
          token?: string
        }
        Update: {
          access_count?: number
          created_at?: string
          created_by?: string | null
          document_id?: string
          expires_at?: string | null
          id?: string
          last_accessed_at?: string | null
          permissions?: string
          revoked_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_share_links_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      document_signature_requests: {
        Row: {
          created_at: string
          created_by: string | null
          document_id: string
          expires_at: string | null
          id: string
          ip_address: string | null
          message: string | null
          sent_at: string | null
          signature_data: string | null
          signature_type: string | null
          signed_at: string | null
          signer_email: string
          signer_name: string | null
          status: string
          token: string
          updated_at: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          document_id: string
          expires_at?: string | null
          id?: string
          ip_address?: string | null
          message?: string | null
          sent_at?: string | null
          signature_data?: string | null
          signature_type?: string | null
          signed_at?: string | null
          signer_email: string
          signer_name?: string | null
          status?: string
          token?: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          document_id?: string
          expires_at?: string | null
          id?: string
          ip_address?: string | null
          message?: string | null
          sent_at?: string | null
          signature_data?: string | null
          signature_type?: string | null
          signed_at?: string | null
          signer_email?: string
          signer_name?: string | null
          status?: string
          token?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "document_signature_requests_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      document_versions: {
        Row: {
          created_at: string
          document_id: string
          file_name: string | null
          file_size_bytes: number | null
          file_type: string | null
          file_url: string
          id: string
          uploaded_by: string | null
          version_no: number
        }
        Insert: {
          created_at?: string
          document_id: string
          file_name?: string | null
          file_size_bytes?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          uploaded_by?: string | null
          version_no: number
        }
        Update: {
          created_at?: string
          document_id?: string
          file_name?: string | null
          file_size_bytes?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          uploaded_by?: string | null
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          category: string
          content_extracted_at: string | null
          content_md: string | null
          created_at: string
          current_version_no: number
          description: string | null
          extraction_error: string | null
          extraction_status: string
          file_name: string
          file_size_bytes: number | null
          file_type: string | null
          file_url: string
          folder: string | null
          id: string
          related_entity_id: string | null
          related_entity_type: string | null
          signed_at: string | null
          source: string
          tags: string[] | null
          title: string
          updated_at: string
          uploaded_by: string | null
          visibility: string
          visible_to_role: Database["public"]["Enums"]["app_role"] | null
        }
        Insert: {
          category?: string
          content_extracted_at?: string | null
          content_md?: string | null
          created_at?: string
          current_version_no?: number
          description?: string | null
          extraction_error?: string | null
          extraction_status?: string
          file_name: string
          file_size_bytes?: number | null
          file_type?: string | null
          file_url: string
          folder?: string | null
          id?: string
          related_entity_id?: string | null
          related_entity_type?: string | null
          signed_at?: string | null
          source?: string
          tags?: string[] | null
          title: string
          updated_at?: string
          uploaded_by?: string | null
          visibility?: string
          visible_to_role?: Database["public"]["Enums"]["app_role"] | null
        }
        Update: {
          category?: string
          content_extracted_at?: string | null
          content_md?: string | null
          created_at?: string
          current_version_no?: number
          description?: string | null
          extraction_error?: string | null
          extraction_status?: string
          file_name?: string
          file_size_bytes?: number | null
          file_type?: string | null
          file_url?: string
          folder?: string | null
          id?: string
          related_entity_id?: string | null
          related_entity_type?: string | null
          signed_at?: string | null
          source?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
          uploaded_by?: string | null
          visibility?: string
          visible_to_role?: Database["public"]["Enums"]["app_role"] | null
        }
        Relationships: []
      }
      dunning_actions: {
        Row: {
          action_type: string
          created_at: string
          email_message_id: string | null
          email_template: string | null
          error_message: string | null
          id: string
          metadata: Json
          recipient_email: string | null
          sequence_id: string
          step_number: number
          triggered_by: string
        }
        Insert: {
          action_type: string
          created_at?: string
          email_message_id?: string | null
          email_template?: string | null
          error_message?: string | null
          id?: string
          metadata?: Json
          recipient_email?: string | null
          sequence_id: string
          step_number: number
          triggered_by?: string
        }
        Update: {
          action_type?: string
          created_at?: string
          email_message_id?: string | null
          email_template?: string | null
          error_message?: string | null
          id?: string
          metadata?: Json
          recipient_email?: string | null
          sequence_id?: string
          step_number?: number
          triggered_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "dunning_actions_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "dunning_sequences"
            referencedColumns: ["id"]
          },
        ]
      }
      dunning_sequences: {
        Row: {
          attempt_count: number
          cancelled_at: string | null
          created_at: string
          currency: string
          current_step: number
          failure_code: string | null
          failure_reason: string | null
          id: string
          metadata: Json
          mrr_at_risk_cents: number
          next_action_at: string | null
          paused_reason: string | null
          paused_until: string | null
          provider_invoice_id: string | null
          recovered_at: string | null
          status: string
          subscription_id: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          cancelled_at?: string | null
          created_at?: string
          currency?: string
          current_step?: number
          failure_code?: string | null
          failure_reason?: string | null
          id?: string
          metadata?: Json
          mrr_at_risk_cents?: number
          next_action_at?: string | null
          paused_reason?: string | null
          paused_until?: string | null
          provider_invoice_id?: string | null
          recovered_at?: string | null
          status?: string
          subscription_id: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          cancelled_at?: string | null
          created_at?: string
          currency?: string
          current_step?: number
          failure_code?: string | null
          failure_reason?: string | null
          id?: string
          metadata?: Json
          mrr_at_risk_cents?: number
          next_action_at?: string | null
          paused_reason?: string | null
          paused_until?: string | null
          provider_invoice_id?: string | null
          recovered_at?: string | null
          status?: string
          subscription_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dunning_sequences_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      email_events: {
        Row: {
          communication_id: string | null
          created_at: string
          event_type: string
          hard_bounce: boolean
          id: string
          message_id: string | null
          payload: Json
          recipient: string | null
        }
        Insert: {
          communication_id?: string | null
          created_at?: string
          event_type: string
          hard_bounce?: boolean
          id?: string
          message_id?: string | null
          payload?: Json
          recipient?: string | null
        }
        Update: {
          communication_id?: string | null
          created_at?: string
          event_type?: string
          hard_bounce?: boolean
          id?: string
          message_id?: string | null
          payload?: Json
          recipient?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_events_communication_id_fkey"
            columns: ["communication_id"]
            isOneToOne: false
            referencedRelation: "outbound_communications"
            referencedColumns: ["id"]
          },
        ]
      }
      email_signatures: {
        Row: {
          created_at: string
          from_address: string | null
          html: string
          id: string
          is_default: boolean
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          from_address?: string | null
          html: string
          id?: string
          is_default?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          from_address?: string | null
          html?: string
          id?: string
          is_default?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      email_suppressions: {
        Row: {
          created_at: string
          email: string
          reason: string
          source_event_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          reason: string
          source_event_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          reason?: string
          source_event_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_suppressions_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "email_events"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          active: boolean
          category: string | null
          created_at: string
          created_by: string | null
          html: string
          id: string
          name: string
          subject: string
          text: string | null
          updated_at: string
          variables: Json
        }
        Insert: {
          active?: boolean
          category?: string | null
          created_at?: string
          created_by?: string | null
          html: string
          id?: string
          name: string
          subject: string
          text?: string | null
          updated_at?: string
          variables?: Json
        }
        Update: {
          active?: boolean
          category?: string | null
          created_at?: string
          created_by?: string | null
          html?: string
          id?: string
          name?: string
          subject?: string
          text?: string | null
          updated_at?: string
          variables?: Json
        }
        Relationships: []
      }
      email_threads: {
        Row: {
          created_at: string
          first_message_at: string
          last_message_at: string
          message_count: number
          related_entity_id: string | null
          related_entity_type: string | null
          subject: string | null
          thread_key: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          first_message_at?: string
          last_message_at?: string
          message_count?: number
          related_entity_id?: string | null
          related_entity_type?: string | null
          subject?: string | null
          thread_key: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          first_message_at?: string
          last_message_at?: string
          message_count?: number
          related_entity_id?: string | null
          related_entity_type?: string | null
          subject?: string | null
          thread_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      employee_benefits: {
        Row: {
          created_at: string
          employee_id: string
          end_date: string | null
          id: string
          notes: string | null
          plan_id: string
          start_date: string
          status: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          end_date?: string | null
          id?: string
          notes?: string | null
          plan_id: string
          start_date?: string
          status?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          end_date?: string | null
          id?: string
          notes?: string | null
          plan_id?: string
          start_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_benefits_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_benefits_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "benefit_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_documents: {
        Row: {
          category: string
          created_at: string
          employee_id: string
          file_name: string
          file_type: string | null
          file_url: string
          id: string
          uploaded_by: string | null
        }
        Insert: {
          category?: string
          created_at?: string
          employee_id: string
          file_name: string
          file_type?: string | null
          file_url: string
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          employee_id?: string
          file_name?: string
          file_type?: string | null
          file_url?: string
          id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_documents_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_skills: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          proficiency_level: number | null
          skill_id: string
          updated_at: string
          years_experience: number | null
        }
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          proficiency_level?: number | null
          skill_id: string
          updated_at?: string
          years_experience?: number | null
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          proficiency_level?: number | null
          skill_id?: string
          updated_at?: string
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_skills_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          avatar_url: string | null
          birth_date: string | null
          created_at: string
          created_by: string | null
          department: string | null
          email: string | null
          emergency_contact: Json | null
          employment_type: string
          end_date: string | null
          id: string
          manager_id: string | null
          monthly_salary_cents: number
          name: string
          notes: string | null
          payroll_country: string
          personal_number: string | null
          phone: string | null
          salary_grade_id: string | null
          salary_structure_id: string | null
          start_date: string | null
          status: string
          tax_rate_pct: number
          title: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          email?: string | null
          emergency_contact?: Json | null
          employment_type?: string
          end_date?: string | null
          id?: string
          manager_id?: string | null
          monthly_salary_cents?: number
          name: string
          notes?: string | null
          payroll_country?: string
          personal_number?: string | null
          phone?: string | null
          salary_grade_id?: string | null
          salary_structure_id?: string | null
          start_date?: string | null
          status?: string
          tax_rate_pct?: number
          title?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          birth_date?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          email?: string | null
          emergency_contact?: Json | null
          employment_type?: string
          end_date?: string | null
          id?: string
          manager_id?: string | null
          monthly_salary_cents?: number
          name?: string
          notes?: string | null
          payroll_country?: string
          personal_number?: string | null
          phone?: string | null
          salary_grade_id?: string | null
          salary_structure_id?: string | null
          start_date?: string | null
          status?: string
          tax_rate_pct?: number
          title?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_payroll_country_fk"
            columns: ["payroll_country"]
            isOneToOne: false
            referencedRelation: "payroll_country_profiles"
            referencedColumns: ["country_code"]
          },
          {
            foreignKeyName: "employees_salary_grade_id_fkey"
            columns: ["salary_grade_id"]
            isOneToOne: false
            referencedRelation: "salary_grades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_salary_structure_id_fkey"
            columns: ["salary_structure_id"]
            isOneToOne: false
            referencedRelation: "salary_structures"
            referencedColumns: ["id"]
          },
        ]
      }
      employment_contract_templates: {
        Row: {
          body_markdown: string
          created_at: string
          created_by: string | null
          default_notice_period_days: number | null
          default_probation_months: number | null
          description: string | null
          employment_type: string
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          updated_at: string
        }
        Insert: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          default_notice_period_days?: number | null
          default_probation_months?: number | null
          description?: string | null
          employment_type?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          default_notice_period_days?: number | null
          default_probation_months?: number | null
          description?: string | null
          employment_type?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      employment_contracts: {
        Row: {
          body_markdown: string
          created_at: string
          created_by: string | null
          currency: string
          employee_id: string
          employment_type: string
          end_date: string | null
          hourly_rate_cents: number | null
          id: string
          metadata: Json
          monthly_salary_cents: number | null
          notice_period_days: number | null
          probation_end_date: string | null
          sent_at: string | null
          signed_at: string | null
          signed_by_employee_at: string | null
          signed_by_employer_at: string | null
          start_date: string
          status: string
          template_id: string | null
          terminated_at: string | null
          termination_reason: string | null
          title: string
          updated_at: string
          weekly_hours: number | null
        }
        Insert: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          employee_id: string
          employment_type?: string
          end_date?: string | null
          hourly_rate_cents?: number | null
          id?: string
          metadata?: Json
          monthly_salary_cents?: number | null
          notice_period_days?: number | null
          probation_end_date?: string | null
          sent_at?: string | null
          signed_at?: string | null
          signed_by_employee_at?: string | null
          signed_by_employer_at?: string | null
          start_date: string
          status?: string
          template_id?: string | null
          terminated_at?: string | null
          termination_reason?: string | null
          title: string
          updated_at?: string
          weekly_hours?: number | null
        }
        Update: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          employee_id?: string
          employment_type?: string
          end_date?: string | null
          hourly_rate_cents?: number | null
          id?: string
          metadata?: Json
          monthly_salary_cents?: number | null
          notice_period_days?: number | null
          probation_end_date?: string | null
          sent_at?: string | null
          signed_at?: string | null
          signed_by_employee_at?: string | null
          signed_by_employer_at?: string | null
          start_date?: string
          status?: string
          template_id?: string | null
          terminated_at?: string | null
          termination_reason?: string | null
          title?: string
          updated_at?: string
          weekly_hours?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employment_contracts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employment_contracts_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "employment_contract_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_followers: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          reason: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          reason?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
      entity_tags: {
        Row: {
          created_at: string
          created_by: string | null
          entity_id: string
          entity_type: string
          id: string
          tag_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          entity_id: string
          entity_type: string
          id?: string
          tag_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment: {
        Row: {
          assigned_to: string | null
          category: string | null
          created_at: string
          fixed_asset_id: string | null
          id: string
          location: string | null
          name: string
          notes: string | null
          purchase_date: string | null
          serial_number: string | null
          status: string
          updated_at: string
          warranty_until: string | null
        }
        Insert: {
          assigned_to?: string | null
          category?: string | null
          created_at?: string
          fixed_asset_id?: string | null
          id?: string
          location?: string | null
          name: string
          notes?: string | null
          purchase_date?: string | null
          serial_number?: string | null
          status?: string
          updated_at?: string
          warranty_until?: string | null
        }
        Update: {
          assigned_to?: string | null
          category?: string | null
          created_at?: string
          fixed_asset_id?: string | null
          id?: string
          location?: string | null
          name?: string
          notes?: string | null
          purchase_date?: string | null
          serial_number?: string | null
          status?: string
          updated_at?: string
          warranty_until?: string | null
        }
        Relationships: []
      }
      exchange_rates: {
        Row: {
          base_currency: string
          created_at: string
          id: string
          quote_currency: string
          rate: number
          rate_date: string
          source: string
        }
        Insert: {
          base_currency: string
          created_at?: string
          id?: string
          quote_currency: string
          rate: number
          rate_date?: string
          source?: string
        }
        Update: {
          base_currency?: string
          created_at?: string
          id?: string
          quote_currency?: string
          rate?: number
          rate_date?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_rates_base_currency_fkey"
            columns: ["base_currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "exchange_rates_quote_currency_fkey"
            columns: ["quote_currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
        ]
      }
      expense_attachments: {
        Row: {
          created_at: string
          expense_id: string
          file_name: string | null
          file_size_bytes: number | null
          file_type: string | null
          file_url: string
          id: string
        }
        Insert: {
          created_at?: string
          expense_id: string
          file_name?: string | null
          file_size_bytes?: number | null
          file_type?: string | null
          file_url: string
          id?: string
        }
        Update: {
          created_at?: string
          expense_id?: string
          file_name?: string | null
          file_size_bytes?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_attachments_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_payments: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string
          id: string
          journal_entry_id: string | null
          method: string
          notes: string | null
          paid_at: string
          recorded_by: string | null
          reference: string | null
          report_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          currency?: string
          id?: string
          journal_entry_id?: string | null
          method?: string
          notes?: string | null
          paid_at?: string
          recorded_by?: string | null
          reference?: string | null
          report_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string
          id?: string
          journal_entry_id?: string | null
          method?: string
          notes?: string | null
          paid_at?: string
          recorded_by?: string | null
          reference?: string | null
          report_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_payments_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_payments_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "expense_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_policies: {
        Row: {
          category: string
          created_at: string
          id: string
          is_active: boolean
          max_amount_cents: number | null
          requires_approval_over_cents: number | null
          requires_receipt: boolean
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          max_amount_cents?: number | null
          requires_approval_over_cents?: number | null
          requires_receipt?: boolean
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          max_amount_cents?: number | null
          requires_approval_over_cents?: number | null
          requires_receipt?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      expense_rate_tables: {
        Row: {
          account_code: string | null
          active: boolean
          code: string
          created_at: string
          currency: string
          id: string
          kind: string
          label: string
          notes: string | null
          rate_cents: number
          unit: string
          updated_at: string
          valid_from: string
        }
        Insert: {
          account_code?: string | null
          active?: boolean
          code: string
          created_at?: string
          currency?: string
          id?: string
          kind: string
          label: string
          notes?: string | null
          rate_cents: number
          unit: string
          updated_at?: string
          valid_from?: string
        }
        Update: {
          account_code?: string | null
          active?: boolean
          code?: string
          created_at?: string
          currency?: string
          id?: string
          kind?: string
          label?: string
          notes?: string | null
          rate_cents?: number
          unit?: string
          updated_at?: string
          valid_from?: string
        }
        Relationships: []
      }
      expense_reports: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          currency: string
          id: string
          journal_entry_id: string | null
          notes: string | null
          period: string
          status: string
          submitted_at: string | null
          total_cents: number
          updated_at: string
          user_id: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          journal_entry_id?: string | null
          notes?: string | null
          period: string
          status?: string
          submitted_at?: string | null
          total_cents?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          journal_entry_id?: string | null
          notes?: string | null
          period?: string
          status?: string
          submitted_at?: string | null
          total_cents?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_reports_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          account_code: string | null
          amount_cents: number
          attendees: Json | null
          category: string
          created_at: string
          currency: string
          description: string
          exchange_rate: number
          expense_date: string
          id: string
          is_representation: boolean
          payroll_export_id: string | null
          quantity: number | null
          rate_code: string | null
          receipt_analyzed: boolean
          receipt_data: Json | null
          receipt_url: string | null
          report_id: string | null
          reverse_charge_rate: number | null
          status: string
          unit: string | null
          updated_at: string
          user_id: string
          vat_cents: number
          vendor: string | null
        }
        Insert: {
          account_code?: string | null
          amount_cents?: number
          attendees?: Json | null
          category?: string
          created_at?: string
          currency?: string
          description?: string
          exchange_rate?: number
          expense_date?: string
          id?: string
          is_representation?: boolean
          payroll_export_id?: string | null
          quantity?: number | null
          rate_code?: string | null
          receipt_analyzed?: boolean
          receipt_data?: Json | null
          receipt_url?: string | null
          report_id?: string | null
          reverse_charge_rate?: number | null
          status?: string
          unit?: string | null
          updated_at?: string
          user_id: string
          vat_cents?: number
          vendor?: string | null
        }
        Update: {
          account_code?: string | null
          amount_cents?: number
          attendees?: Json | null
          category?: string
          created_at?: string
          currency?: string
          description?: string
          exchange_rate?: number
          expense_date?: string
          id?: string
          is_representation?: boolean
          payroll_export_id?: string | null
          quantity?: number | null
          rate_code?: string | null
          receipt_analyzed?: boolean
          receipt_data?: Json | null
          receipt_url?: string | null
          report_id?: string | null
          reverse_charge_rate?: number | null
          status?: string
          unit?: string | null
          updated_at?: string
          user_id?: string
          vat_cents?: number
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_payroll_export_id_fkey"
            columns: ["payroll_export_id"]
            isOneToOne: false
            referencedRelation: "payroll_exports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "expense_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      federation_connections: {
        Row: {
          api_key_id: string | null
          created_at: string
          direction: Database["public"]["Enums"]["connection_direction"]
          endpoint_url: string | null
          id: string
          last_activity_at: string | null
          metadata: Json
          outbound_token: string | null
          peer_id: string
          request_count: number
          status: string
          transport: Database["public"]["Enums"]["connection_transport"]
          updated_at: string
        }
        Insert: {
          api_key_id?: string | null
          created_at?: string
          direction: Database["public"]["Enums"]["connection_direction"]
          endpoint_url?: string | null
          id?: string
          last_activity_at?: string | null
          metadata?: Json
          outbound_token?: string | null
          peer_id: string
          request_count?: number
          status?: string
          transport: Database["public"]["Enums"]["connection_transport"]
          updated_at?: string
        }
        Update: {
          api_key_id?: string | null
          created_at?: string
          direction?: Database["public"]["Enums"]["connection_direction"]
          endpoint_url?: string | null
          id?: string
          last_activity_at?: string | null
          metadata?: Json
          outbound_token?: string | null
          peer_id?: string
          request_count?: number
          status?: string
          transport?: Database["public"]["Enums"]["connection_transport"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "federation_connections_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_connections_peer_id_fkey"
            columns: ["peer_id"]
            isOneToOne: false
            referencedRelation: "a2a_peers"
            referencedColumns: ["id"]
          },
        ]
      }
      federation_peer_missions: {
        Row: {
          created_at: string | null
          focus_resources: string[] | null
          focus_tools: string[] | null
          id: string
          instructions: string
          mission_id: string
          mission_name: string
          peer_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          focus_resources?: string[] | null
          focus_tools?: string[] | null
          id?: string
          instructions: string
          mission_id: string
          mission_name: string
          peer_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          focus_resources?: string[] | null
          focus_tools?: string[] | null
          id?: string
          instructions?: string
          mission_id?: string
          mission_name?: string
          peer_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "federation_peer_missions_peer_id_fkey"
            columns: ["peer_id"]
            isOneToOne: true
            referencedRelation: "a2a_peers"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          comments: string | null
          created_at: string
          feedback_type: string
          giver_id: string | null
          giver_user_id: string | null
          id: string
          improvements: string | null
          is_anonymous: boolean
          rating: number | null
          receiver_id: string
          related_review_id: string | null
          strengths: string | null
          updated_at: string
          visibility: string
        }
        Insert: {
          comments?: string | null
          created_at?: string
          feedback_type?: string
          giver_id?: string | null
          giver_user_id?: string | null
          id?: string
          improvements?: string | null
          is_anonymous?: boolean
          rating?: number | null
          receiver_id: string
          related_review_id?: string | null
          strengths?: string | null
          updated_at?: string
          visibility?: string
        }
        Update: {
          comments?: string | null
          created_at?: string
          feedback_type?: string
          giver_id?: string | null
          giver_user_id?: string | null
          id?: string
          improvements?: string | null
          is_anonymous?: boolean
          rating?: number | null
          receiver_id?: string
          related_review_id?: string | null
          strengths?: string | null
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_giver_id_fkey"
            columns: ["giver_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_positions: {
        Row: {
          active: boolean
          country_codes: string[]
          created_at: string
          id: string
          label: string
          locale: string
          note: string | null
          override_rate: number | null
          position_id: string
          sequence: number
          updated_at: string
          vat_required: boolean
        }
        Insert: {
          active?: boolean
          country_codes?: string[]
          created_at?: string
          id?: string
          label: string
          locale: string
          note?: string | null
          override_rate?: number | null
          position_id: string
          sequence?: number
          updated_at?: string
          vat_required?: boolean
        }
        Update: {
          active?: boolean
          country_codes?: string[]
          created_at?: string
          id?: string
          label?: string
          locale?: string
          note?: string | null
          override_rate?: number | null
          position_id?: string
          sequence?: number
          updated_at?: string
          vat_required?: boolean
        }
        Relationships: []
      }
      fixed_assets: {
        Row: {
          accumulated_account: string
          accumulated_cents: number
          asset_account: string
          cost_cents: number
          created_at: string
          declining_rate: number | null
          depreciation_account: string
          depreciation_method: string
          description: string | null
          disposed_amount_cents: number | null
          disposed_at: string | null
          id: string
          in_service_date: string
          location: string | null
          name: string
          parent_asset_id: string | null
          purchase_date: string
          salvage_cents: number
          status: string
          total_expected_units: number | null
          units_depreciated: number
          updated_at: string
          useful_life_months: number
        }
        Insert: {
          accumulated_account?: string
          accumulated_cents?: number
          asset_account?: string
          cost_cents: number
          created_at?: string
          declining_rate?: number | null
          depreciation_account?: string
          depreciation_method?: string
          description?: string | null
          disposed_amount_cents?: number | null
          disposed_at?: string | null
          id?: string
          in_service_date?: string
          location?: string | null
          name: string
          parent_asset_id?: string | null
          purchase_date?: string
          salvage_cents?: number
          status?: string
          total_expected_units?: number | null
          units_depreciated?: number
          updated_at?: string
          useful_life_months: number
        }
        Update: {
          accumulated_account?: string
          accumulated_cents?: number
          asset_account?: string
          cost_cents?: number
          created_at?: string
          declining_rate?: number | null
          depreciation_account?: string
          depreciation_method?: string
          description?: string | null
          disposed_amount_cents?: number | null
          disposed_at?: string | null
          id?: string
          in_service_date?: string
          location?: string | null
          name?: string
          parent_asset_id?: string | null
          purchase_date?: string
          salvage_cents?: number
          status?: string
          total_expected_units?: number | null
          units_depreciated?: number
          updated_at?: string
          useful_life_months?: number
        }
        Relationships: [
          {
            foreignKeyName: "fixed_assets_parent_asset_id_fkey"
            columns: ["parent_asset_id"]
            isOneToOne: false
            referencedRelation: "fixed_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      flowpilot_briefings: {
        Row: {
          action_items: Json
          created_at: string
          emailed_at: string | null
          id: string
          metrics: Json
          read_at: string | null
          sections: Json
          summary: string
          title: string
          type: string
        }
        Insert: {
          action_items?: Json
          created_at?: string
          emailed_at?: string | null
          id?: string
          metrics?: Json
          read_at?: string | null
          sections?: Json
          summary: string
          title: string
          type?: string
        }
        Update: {
          action_items?: Json
          created_at?: string
          emailed_at?: string | null
          id?: string
          metrics?: Json
          read_at?: string | null
          sections?: Json
          summary?: string
          title?: string
          type?: string
        }
        Relationships: []
      }
      flowtable_bases: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          icon: string | null
          id: string
          name: string
          owner_id: string | null
          slug: string
          updated_at: string
          workspace_shared: boolean
        }
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          owner_id?: string | null
          slug: string
          updated_at?: string
          workspace_shared?: boolean
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          owner_id?: string | null
          slug?: string
          updated_at?: string
          workspace_shared?: boolean
        }
        Relationships: []
      }
      flowtable_fields: {
        Row: {
          created_at: string
          id: string
          key: string
          name: string
          options: Json
          position: number
          table_id: string
          type: string
          width: number
        }
        Insert: {
          created_at?: string
          id?: string
          key: string
          name: string
          options?: Json
          position?: number
          table_id: string
          type?: string
          width?: number
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          name?: string
          options?: Json
          position?: number
          table_id?: string
          type?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "flowtable_fields_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "flowtable_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      flowtable_records: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          position: number
          table_id: string
          updated_at: string
          values: Json
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          position?: number
          table_id: string
          updated_at?: string
          values?: Json
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          position?: number
          table_id?: string
          updated_at?: string
          values?: Json
        }
        Relationships: [
          {
            foreignKeyName: "flowtable_records_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "flowtable_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      flowtable_tables: {
        Row: {
          base_id: string
          created_at: string
          id: string
          name: string
          position: number
          slug: string
          updated_at: string
          view_config: Json
          view_mode: string
        }
        Insert: {
          base_id: string
          created_at?: string
          id?: string
          name: string
          position?: number
          slug: string
          updated_at?: string
          view_config?: Json
          view_mode?: string
        }
        Update: {
          base_id?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
          slug?: string
          updated_at?: string
          view_config?: Json
          view_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "flowtable_tables_base_id_fkey"
            columns: ["base_id"]
            isOneToOne: false
            referencedRelation: "flowtable_bases"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          block_id: string
          created_at: string
          data: Json
          form_name: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          lead_id: string | null
          metadata: Json | null
          page_id: string | null
        }
        Insert: {
          block_id: string
          created_at?: string
          data?: Json
          form_name?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          lead_id?: string | null
          metadata?: Json | null
          page_id?: string | null
        }
        Update: {
          block_id?: string
          created_at?: string
          data?: Json
          form_name?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          lead_id?: string | null
          metadata?: Json | null
          page_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      fx_forward_contracts: {
        Row: {
          amount_cents: number
          base_currency: string
          contract_ref: string | null
          counterparty: string | null
          created_at: string
          created_by: string | null
          direction: string
          forward_rate: number
          id: string
          journal_id: string | null
          notes: string | null
          quote_currency: string
          realized_gain_cents: number | null
          settled_at: string | null
          settled_rate: number | null
          status: string
          trade_date: string
          updated_at: string
          value_date: string
        }
        Insert: {
          amount_cents: number
          base_currency: string
          contract_ref?: string | null
          counterparty?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          forward_rate: number
          id?: string
          journal_id?: string | null
          notes?: string | null
          quote_currency?: string
          realized_gain_cents?: number | null
          settled_at?: string | null
          settled_rate?: number | null
          status?: string
          trade_date?: string
          updated_at?: string
          value_date: string
        }
        Update: {
          amount_cents?: number
          base_currency?: string
          contract_ref?: string | null
          counterparty?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          forward_rate?: number
          id?: string
          journal_id?: string | null
          notes?: string | null
          quote_currency?: string
          realized_gain_cents?: number | null
          settled_at?: string | null
          settled_rate?: number | null
          status?: string
          trade_date?: string
          updated_at?: string
          value_date?: string
        }
        Relationships: []
      }
      gift_cards: {
        Row: {
          balance_cents: number
          code: string
          created_at: string
          currency: string
          id: string
          initial_balance_cents: number
          is_active: boolean
          updated_at: string
        }
        Insert: {
          balance_cents?: number
          code: string
          created_at?: string
          currency?: string
          id?: string
          initial_balance_cents?: number
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          balance_cents?: number
          code?: string
          created_at?: string
          currency?: string
          id?: string
          initial_balance_cents?: number
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      global_blocks: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          data: Json
          id: string
          is_active: boolean
          slot: string
          type: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          data?: Json
          id?: string
          is_active?: boolean
          slot: string
          type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          data?: Json
          id?: string
          is_active?: boolean
          slot?: string
          type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      goods_receipt_lines: {
        Row: {
          created_at: string
          goods_receipt_id: string
          id: string
          po_line_id: string
          quantity_received: number
        }
        Insert: {
          created_at?: string
          goods_receipt_id: string
          id?: string
          po_line_id: string
          quantity_received?: number
        }
        Update: {
          created_at?: string
          goods_receipt_id?: string
          id?: string
          po_line_id?: string
          quantity_received?: number
        }
        Relationships: [
          {
            foreignKeyName: "goods_receipt_lines_goods_receipt_id_fkey"
            columns: ["goods_receipt_id"]
            isOneToOne: false
            referencedRelation: "goods_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_lines_po_line_id_fkey"
            columns: ["po_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      goods_receipts: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          purchase_order_id: string
          received_date: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          purchase_order_id: string
          received_date?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          purchase_order_id?: string
          received_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "goods_receipts_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      handbook_chapter_revisions: {
        Row: {
          action: string
          chapter_id: string
          content_md: string
          edited_by: string | null
          file_path: string
          frontmatter: Json
          id: string
          repo_name: string
          repo_owner: string
          revised_at: string
          revision_no: number
          sha: string
          slug: string
          sort_order: number
          title: string
        }
        Insert: {
          action?: string
          chapter_id: string
          content_md?: string
          edited_by?: string | null
          file_path: string
          frontmatter?: Json
          id?: string
          repo_name: string
          repo_owner: string
          revised_at?: string
          revision_no: number
          sha?: string
          slug: string
          sort_order?: number
          title: string
        }
        Update: {
          action?: string
          chapter_id?: string
          content_md?: string
          edited_by?: string | null
          file_path?: string
          frontmatter?: Json
          id?: string
          repo_name?: string
          repo_owner?: string
          revised_at?: string
          revision_no?: number
          sha?: string
          slug?: string
          sort_order?: number
          title?: string
        }
        Relationships: []
      }
      handbook_chapters: {
        Row: {
          content: string
          created_at: string
          file_path: string
          frontmatter: Json
          id: string
          repo_name: string
          repo_owner: string
          sha: string
          slug: string
          sort_order: number
          synced_at: string
          title: string
          updated_at: string
        }
        Insert: {
          content?: string
          created_at?: string
          file_path: string
          frontmatter?: Json
          id?: string
          repo_name: string
          repo_owner: string
          sha?: string
          slug?: string
          sort_order?: number
          synced_at?: string
          title?: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          file_path?: string
          frontmatter?: Json
          id?: string
          repo_name?: string
          repo_owner?: string
          sha?: string
          slug?: string
          sort_order?: number
          synced_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      inbound_email_accounts: {
        Row: {
          alias_domains: string[]
          composio_account_id: string | null
          created_at: string
          email_address: string
          enabled: boolean
          id: string
          is_shared: boolean
          last_history_id: string | null
          last_received_at: string | null
          metadata: Json
          provider: string
          route_mode: string
          updated_at: string
          user_id: string | null
          watch_expires_at: string | null
        }
        Insert: {
          alias_domains?: string[]
          composio_account_id?: string | null
          created_at?: string
          email_address: string
          enabled?: boolean
          id?: string
          is_shared?: boolean
          last_history_id?: string | null
          last_received_at?: string | null
          metadata?: Json
          provider?: string
          route_mode?: string
          updated_at?: string
          user_id?: string | null
          watch_expires_at?: string | null
        }
        Update: {
          alias_domains?: string[]
          composio_account_id?: string | null
          created_at?: string
          email_address?: string
          enabled?: boolean
          id?: string
          is_shared?: boolean
          last_history_id?: string | null
          last_received_at?: string | null
          metadata?: Json
          provider?: string
          route_mode?: string
          updated_at?: string
          user_id?: string | null
          watch_expires_at?: string | null
        }
        Relationships: []
      }
      installed_template: {
        Row: {
          id: string
          installed_at: string
          manifest: Json
          template_id: string
          template_name: string
        }
        Insert: {
          id?: string
          installed_at?: string
          manifest?: Json
          template_id: string
          template_name: string
        }
        Update: {
          id?: string
          installed_at?: string
          manifest?: Json
          template_id?: string
          template_name?: string
        }
        Relationships: []
      }
      interviews: {
        Row: {
          application_id: string
          calendar_event_id: string | null
          created_at: string
          created_by: string | null
          feedback: string | null
          id: string
          interviewer_id: string | null
          kind: string
          location: string | null
          meeting_url: string | null
          rating: number | null
          scheduled_end: string
          scheduled_start: string
          status: string
          updated_at: string
        }
        Insert: {
          application_id: string
          calendar_event_id?: string | null
          created_at?: string
          created_by?: string | null
          feedback?: string | null
          id?: string
          interviewer_id?: string | null
          kind?: string
          location?: string | null
          meeting_url?: string | null
          rating?: number | null
          scheduled_end: string
          scheduled_start: string
          status?: string
          updated_at?: string
        }
        Update: {
          application_id?: string
          calendar_event_id?: string | null
          created_at?: string
          created_by?: string | null
          feedback?: string | null
          id?: string
          interviewer_id?: string | null
          kind?: string
          location?: string | null
          meeting_url?: string | null
          rating?: number | null
          scheduled_end?: string
          scheduled_start?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interviews_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_count_lines: {
        Row: {
          count_id: string
          counted_qty: number
          created_at: string
          id: string
          lot_id: string | null
          product_id: string
          system_qty: number
          variance: number | null
        }
        Insert: {
          count_id: string
          counted_qty?: number
          created_at?: string
          id?: string
          lot_id?: string | null
          product_id: string
          system_qty?: number
          variance?: number | null
        }
        Update: {
          count_id?: string
          counted_qty?: number
          created_at?: string
          id?: string
          lot_id?: string | null
          product_id?: string
          system_qty?: number
          variance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_count_lines_count_id_fkey"
            columns: ["count_id"]
            isOneToOne: false
            referencedRelation: "inventory_counts"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_counts: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          location_id: string
          notes: string | null
          posted_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          location_id: string
          notes?: string | null
          posted_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          location_id?: string
          notes?: string | null
          posted_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      inventory_receipt_lines: {
        Row: {
          created_at: string
          id: string
          lot_id: string | null
          product_id: string
          putaway_move_id: string | null
          qc_notes: string | null
          qc_status: string
          quantity: number
          receipt_id: string
          target_location_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          lot_id?: string | null
          product_id: string
          putaway_move_id?: string | null
          qc_notes?: string | null
          qc_status?: string
          quantity: number
          receipt_id: string
          target_location_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          lot_id?: string | null
          product_id?: string
          putaway_move_id?: string | null
          qc_notes?: string | null
          qc_status?: string
          quantity?: number
          receipt_id?: string
          target_location_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_receipt_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "stock_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_receipt_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_lots"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "inventory_receipt_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_receipt_lines_putaway_move_id_fkey"
            columns: ["putaway_move_id"]
            isOneToOne: false
            referencedRelation: "stock_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_receipt_lines_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "inventory_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_receipt_lines_target_location_id_fkey"
            columns: ["target_location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_receipts: {
        Row: {
          created_at: string
          created_by: string | null
          done_at: string | null
          id: string
          notes: string | null
          partner_id: string | null
          purchase_order_id: string | null
          putaway_at: string | null
          qc_at: string | null
          received_at: string
          reference: string
          status: string
          updated_at: string
          vendor_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          id?: string
          notes?: string | null
          partner_id?: string | null
          purchase_order_id?: string | null
          putaway_at?: string | null
          qc_at?: string | null
          received_at?: string
          reference?: string
          status?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          id?: string
          notes?: string | null
          partner_id?: string | null
          purchase_order_id?: string | null
          putaway_at?: string | null
          qc_at?: string | null
          received_at?: string
          reference?: string
          status?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_receipts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_receipts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_receipts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_receipts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_receipts_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_receipts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "inventory_receipts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_transfer_lines: {
        Row: {
          created_at: string
          id: string
          lot_id: string | null
          move_id: string | null
          product_id: string
          quantity: number
          transfer_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          lot_id?: string | null
          move_id?: string | null
          product_id: string
          quantity: number
          transfer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          lot_id?: string | null
          move_id?: string | null
          product_id?: string
          quantity?: number
          transfer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transfer_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "stock_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transfer_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_lots"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "inventory_transfer_lines_move_id_fkey"
            columns: ["move_id"]
            isOneToOne: false
            referencedRelation: "stock_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transfer_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transfer_lines_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "inventory_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_transfers: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          from_location_id: string
          id: string
          notes: string | null
          reference: string
          scheduled_date: string | null
          status: string
          to_location_id: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          from_location_id: string
          id?: string
          notes?: string | null
          reference?: string
          scheduled_date?: string | null
          status?: string
          to_location_id: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          from_location_id?: string
          id?: string
          notes?: string | null
          reference?: string
          scheduled_date?: string | null
          status?: string
          to_location_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transfers_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transfers_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_dunning_actions: {
        Row: {
          action_type: string
          created_at: string
          days_overdue: number | null
          error_message: string | null
          executed_at: string
          executed_on: string
          id: string
          invoice_id: string
          metadata: Json
          recipient_email: string | null
          status: string
          step_name: string
        }
        Insert: {
          action_type?: string
          created_at?: string
          days_overdue?: number | null
          error_message?: string | null
          executed_at?: string
          executed_on?: string
          id?: string
          invoice_id: string
          metadata?: Json
          recipient_email?: string | null
          status?: string
          step_name: string
        }
        Update: {
          action_type?: string
          created_at?: string
          days_overdue?: number | null
          error_message?: string | null
          executed_at?: string
          executed_on?: string
          id?: string
          invoice_id?: string
          metadata?: Json
          recipient_email?: string | null
          status?: string
          step_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_dunning_actions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          company_id: string | null
          contract_id: string | null
          created_at: string
          created_by: string | null
          credited_invoice_id: string | null
          currency: string
          customer_email: string | null
          customer_name: string | null
          deal_id: string | null
          due_date: string | null
          exchange_rate: number
          id: string
          invoice_number: string
          invoice_type: string
          issue_date: string
          lead_id: string | null
          line_items: Json
          notes: string | null
          order_id: string | null
          paid_amount_cents: number
          paid_at: string | null
          partner_bank_id: string | null
          partner_id: string | null
          partner_invoice_id: string | null
          partner_shipping_id: string | null
          payment_terms: string | null
          payment_url: string | null
          project_id: string | null
          public_token: string | null
          reconciliation_id: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subscription_id: string | null
          subtotal_cents: number
          tax_cents: number
          tax_rate: number
          total_cents: number
          updated_at: string
          viewed_at: string | null
        }
        Insert: {
          company_id?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          credited_invoice_id?: string | null
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          deal_id?: string | null
          due_date?: string | null
          exchange_rate?: number
          id?: string
          invoice_number: string
          invoice_type?: string
          issue_date?: string
          lead_id?: string | null
          line_items?: Json
          notes?: string | null
          order_id?: string | null
          paid_amount_cents?: number
          paid_at?: string | null
          partner_bank_id?: string | null
          partner_id?: string | null
          partner_invoice_id?: string | null
          partner_shipping_id?: string | null
          payment_terms?: string | null
          payment_url?: string | null
          project_id?: string | null
          public_token?: string | null
          reconciliation_id?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subscription_id?: string | null
          subtotal_cents?: number
          tax_cents?: number
          tax_rate?: number
          total_cents?: number
          updated_at?: string
          viewed_at?: string | null
        }
        Update: {
          company_id?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          credited_invoice_id?: string | null
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          deal_id?: string | null
          due_date?: string | null
          exchange_rate?: number
          id?: string
          invoice_number?: string
          invoice_type?: string
          issue_date?: string
          lead_id?: string | null
          line_items?: Json
          notes?: string | null
          order_id?: string | null
          paid_amount_cents?: number
          paid_at?: string | null
          partner_bank_id?: string | null
          partner_id?: string | null
          partner_invoice_id?: string | null
          partner_shipping_id?: string | null
          payment_terms?: string | null
          payment_url?: string | null
          project_id?: string | null
          public_token?: string | null
          reconciliation_id?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subscription_id?: string | null
          subtotal_cents?: number
          tax_cents?: number
          tax_rate?: number
          total_cents?: number
          updated_at?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_credited_invoice_id_fkey"
            columns: ["credited_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_bank_id_fkey"
            columns: ["partner_bank_id"]
            isOneToOne: false
            referencedRelation: "partner_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "payment_reconciliations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      job_offers: {
        Row: {
          application_id: string
          body_markdown: string | null
          created_at: string
          created_by: string | null
          currency: string
          expires_at: string | null
          id: string
          notes: string | null
          responded_at: string | null
          salary_cents: number | null
          sent_at: string | null
          start_date: string | null
          status: string
          template_id: string | null
          updated_at: string
        }
        Insert: {
          application_id: string
          body_markdown?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          expires_at?: string | null
          id?: string
          notes?: string | null
          responded_at?: string | null
          salary_cents?: number | null
          sent_at?: string | null
          start_date?: string | null
          status?: string
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          application_id?: string
          body_markdown?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          expires_at?: string | null
          id?: string
          notes?: string | null
          responded_at?: string | null
          salary_cents?: number | null
          sent_at?: string | null
          start_date?: string | null
          status?: string
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_offers_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_offers_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "employment_contract_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      job_postings: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string | null
          currency: string
          department: string | null
          description: string | null
          employment_type: Database["public"]["Enums"]["employment_kind"]
          external_apply_url: string | null
          hero_image_url: string | null
          hiring_manager_id: string | null
          id: string
          location: string | null
          meta: Json
          nice_to_have_skills: string[] | null
          perks: string[] | null
          published_at: string | null
          remote_policy: string | null
          required_skills: string[] | null
          requirements: string | null
          responsibilities: string | null
          salary_max_cents: number | null
          salary_min_cents: number | null
          slug: string
          status: Database["public"]["Enums"]["job_posting_status"]
          title: string
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          department?: string | null
          description?: string | null
          employment_type?: Database["public"]["Enums"]["employment_kind"]
          external_apply_url?: string | null
          hero_image_url?: string | null
          hiring_manager_id?: string | null
          id?: string
          location?: string | null
          meta?: Json
          nice_to_have_skills?: string[] | null
          perks?: string[] | null
          published_at?: string | null
          remote_policy?: string | null
          required_skills?: string[] | null
          requirements?: string | null
          responsibilities?: string | null
          salary_max_cents?: number | null
          salary_min_cents?: number | null
          slug: string
          status?: Database["public"]["Enums"]["job_posting_status"]
          title: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          department?: string | null
          description?: string | null
          employment_type?: Database["public"]["Enums"]["employment_kind"]
          external_apply_url?: string | null
          hero_image_url?: string | null
          hiring_manager_id?: string | null
          id?: string
          location?: string | null
          meta?: Json
          nice_to_have_skills?: string[] | null
          perks?: string[] | null
          published_at?: string | null
          remote_policy?: string | null
          required_skills?: string[] | null
          requirements?: string | null
          responsibilities?: string | null
          salary_max_cents?: number | null
          salary_min_cents?: number | null
          slug?: string
          status?: Database["public"]["Enums"]["job_posting_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_postings_hiring_manager_id_fkey"
            columns: ["hiring_manager_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_postings_hiring_manager_id_fkey"
            columns: ["hiring_manager_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          commercial_partner_id: string | null
          created_at: string
          created_by: string | null
          description: string
          entry_date: string
          id: string
          invoice_id: string | null
          journal_id: string | null
          match_source: string | null
          partner_id: string | null
          reference_number: string | null
          reversed_by: string | null
          reverses: string | null
          source: string
          status: string
          subsidiary_id: string | null
          template_id: string | null
          updated_at: string
          vendor_id: string | null
          voucher_number: number | null
          voucher_series: string | null
          voucher_year: number | null
        }
        Insert: {
          commercial_partner_id?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          entry_date?: string
          id?: string
          invoice_id?: string | null
          journal_id?: string | null
          match_source?: string | null
          partner_id?: string | null
          reference_number?: string | null
          reversed_by?: string | null
          reverses?: string | null
          source?: string
          status?: string
          subsidiary_id?: string | null
          template_id?: string | null
          updated_at?: string
          vendor_id?: string | null
          voucher_number?: number | null
          voucher_series?: string | null
          voucher_year?: number | null
        }
        Update: {
          commercial_partner_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          entry_date?: string
          id?: string
          invoice_id?: string | null
          journal_id?: string | null
          match_source?: string | null
          partner_id?: string | null
          reference_number?: string | null
          reversed_by?: string | null
          reverses?: string | null
          source?: string
          status?: string
          subsidiary_id?: string | null
          template_id?: string | null
          updated_at?: string
          vendor_id?: string | null
          voucher_number?: number | null
          voucher_series?: string | null
          voucher_year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "journals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_reversed_by_fkey"
            columns: ["reversed_by"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_reverses_fkey"
            columns: ["reverses"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_subsidiary_id_fkey"
            columns: ["subsidiary_id"]
            isOneToOne: false
            referencedRelation: "subsidiaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "accounting_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "journal_entries_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entry_documents: {
        Row: {
          created_at: string
          document_id: string | null
          file_name: string | null
          file_type: string | null
          file_url: string | null
          id: string
          journal_entry_id: string
          kind: string
          label: string | null
          sort_order: number
          source: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          document_id?: string | null
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          journal_entry_id: string
          kind?: string
          label?: string | null
          sort_order?: number
          source?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          document_id?: string | null
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          journal_entry_id?: string
          kind?: string
          label?: string | null
          sort_order?: number
          source?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_entry_documents_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_documents_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entry_line_taxes: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          journal_entry_line_id: string
          tax_code_id: string
          tax_grid_id: string
        }
        Insert: {
          amount_cents?: number
          created_at?: string
          id?: string
          journal_entry_line_id: string
          tax_code_id: string
          tax_grid_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          journal_entry_line_id?: string
          tax_code_id?: string
          tax_grid_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entry_line_taxes_journal_entry_line_id_fkey"
            columns: ["journal_entry_line_id"]
            isOneToOne: false
            referencedRelation: "journal_entry_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_line_taxes_tax_code_id_fkey"
            columns: ["tax_code_id"]
            isOneToOne: false
            referencedRelation: "tax_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_line_taxes_tax_grid_id_fkey"
            columns: ["tax_grid_id"]
            isOneToOne: false
            referencedRelation: "tax_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entry_lines: {
        Row: {
          account_code: string
          account_name: string
          created_at: string
          credit_cents: number
          debit_cents: number
          description: string | null
          id: string
          journal_entry_id: string
          partner_id: string | null
          tax_amount_cents: number | null
          tax_base_cents: number | null
          tax_code_id: string | null
        }
        Insert: {
          account_code: string
          account_name: string
          created_at?: string
          credit_cents?: number
          debit_cents?: number
          description?: string | null
          id?: string
          journal_entry_id: string
          partner_id?: string | null
          tax_amount_cents?: number | null
          tax_base_cents?: number | null
          tax_code_id?: string | null
        }
        Update: {
          account_code?: string
          account_name?: string
          created_at?: string
          credit_cents?: number
          debit_cents?: number
          description?: string | null
          id?: string
          journal_entry_id?: string
          partner_id?: string | null
          tax_amount_cents?: number | null
          tax_base_cents?: number | null
          tax_code_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_entry_lines_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_tax_code_id_fkey"
            columns: ["tax_code_id"]
            isOneToOne: false
            referencedRelation: "tax_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      journals: {
        Row: {
          code: string
          created_at: string
          currency: string
          default_account_code: string | null
          description: string | null
          id: string
          is_active: boolean
          journal_type: string
          name: string
          sequence_prefix: string | null
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          currency?: string
          default_account_code?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          journal_type: string
          name: string
          sequence_prefix?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          currency?: string
          default_account_code?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          journal_type?: string
          name?: string
          sequence_prefix?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      kb_article_revisions: {
        Row: {
          action: string
          answer_json: Json
          answer_text: string | null
          article_id: string
          category_id: string | null
          edited_by: string | null
          id: string
          question: string
          revised_at: string
          revision_no: number
          slug: string
          title: string
        }
        Insert: {
          action?: string
          answer_json?: Json
          answer_text?: string | null
          article_id: string
          category_id?: string | null
          edited_by?: string | null
          id?: string
          question: string
          revised_at?: string
          revision_no: number
          slug: string
          title: string
        }
        Update: {
          action?: string
          answer_json?: Json
          answer_text?: string | null
          article_id?: string
          category_id?: string | null
          edited_by?: string | null
          id?: string
          question?: string
          revised_at?: string
          revision_no?: number
          slug?: string
          title?: string
        }
        Relationships: []
      }
      kb_articles: {
        Row: {
          answer_json: Json | null
          answer_text: string | null
          category_id: string
          created_at: string
          created_by: string | null
          helpful_count: number | null
          id: string
          include_in_chat: boolean | null
          is_featured: boolean | null
          is_published: boolean | null
          locale: string | null
          meta_json: Json | null
          needs_improvement: boolean | null
          negative_feedback_count: number | null
          not_helpful_count: number | null
          positive_feedback_count: number | null
          question: string
          slug: string
          sort_order: number | null
          title: string
          translation_group_id: string | null
          updated_at: string
          updated_by: string | null
          views_count: number | null
          visibility: string
        }
        Insert: {
          answer_json?: Json | null
          answer_text?: string | null
          category_id: string
          created_at?: string
          created_by?: string | null
          helpful_count?: number | null
          id?: string
          include_in_chat?: boolean | null
          is_featured?: boolean | null
          is_published?: boolean | null
          locale?: string | null
          meta_json?: Json | null
          needs_improvement?: boolean | null
          negative_feedback_count?: number | null
          not_helpful_count?: number | null
          positive_feedback_count?: number | null
          question: string
          slug: string
          sort_order?: number | null
          title: string
          translation_group_id?: string | null
          updated_at?: string
          updated_by?: string | null
          views_count?: number | null
          visibility?: string
        }
        Update: {
          answer_json?: Json | null
          answer_text?: string | null
          category_id?: string
          created_at?: string
          created_by?: string | null
          helpful_count?: number | null
          id?: string
          include_in_chat?: boolean | null
          is_featured?: boolean | null
          is_published?: boolean | null
          locale?: string | null
          meta_json?: Json | null
          needs_improvement?: boolean | null
          negative_feedback_count?: number | null
          not_helpful_count?: number | null
          positive_feedback_count?: number | null
          question?: string
          slug?: string
          sort_order?: number | null
          title?: string
          translation_group_id?: string | null
          updated_at?: string
          updated_by?: string | null
          views_count?: number | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "kb_articles_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "kb_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      kb_categories: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          parent_id: string | null
          slug: string
          sort_order: number | null
          translations: Json | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          parent_id?: string | null
          slug: string
          sort_order?: number | null
          translations?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number | null
          translations?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kb_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "kb_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_chunks: {
        Row: {
          chunk_index: number
          content: string
          content_hash: string
          embedding: string | null
          embedding_model: string | null
          entity_id: string
          id: string
          metadata: Json
          source_table: string
          title: string
          tsv: unknown
          updated_at: string
          visibility: string
        }
        Insert: {
          chunk_index: number
          content: string
          content_hash: string
          embedding?: string | null
          embedding_model?: string | null
          entity_id: string
          id?: string
          metadata?: Json
          source_table: string
          title: string
          tsv?: unknown
          updated_at?: string
          visibility?: string
        }
        Update: {
          chunk_index?: number
          content?: string
          content_hash?: string
          embedding?: string | null
          embedding_model?: string | null
          entity_id?: string
          id?: string
          metadata?: Json
          source_table?: string
          title?: string
          tsv?: unknown
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      knowledge_gap_log: {
        Row: {
          asked_at: string
          chunk_count: number
          conversation_id: string | null
          id: string
          question: string
          surface: string
          top_semantic: number | null
        }
        Insert: {
          asked_at?: string
          chunk_count?: number
          conversation_id?: string | null
          id?: string
          question: string
          surface?: string
          top_semantic?: number | null
        }
        Update: {
          asked_at?: string
          chunk_count?: number
          conversation_id?: string | null
          id?: string
          question?: string
          surface?: string
          top_semantic?: number | null
        }
        Relationships: []
      }
      knowledge_index_queue: {
        Row: {
          attempts: number
          entity_id: string
          last_error: string | null
          op: string
          queued_at: string
          source_table: string
        }
        Insert: {
          attempts?: number
          entity_id: string
          last_error?: string | null
          op?: string
          queued_at?: string
          source_table: string
        }
        Update: {
          attempts?: number
          entity_id?: string
          last_error?: string | null
          op?: string
          queued_at?: string
          source_table?: string
        }
        Relationships: []
      }
      landed_costs: {
        Row: {
          amount_cents: number
          created_at: string
          description: string | null
          id: string
          journal_entry_id: string | null
          method: string
          reference_id: string
          reference_type: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          description?: string | null
          id?: string
          journal_entry_id?: string | null
          method?: string
          reference_id: string
          reference_type: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          description?: string | null
          id?: string
          journal_entry_id?: string | null
          method?: string
          reference_id?: string
          reference_type?: string
        }
        Relationships: []
      }
      lead_activities: {
        Row: {
          created_at: string
          created_by: string | null
          edited_at: string | null
          edited_by: string | null
          id: string
          lead_id: string
          metadata: Json | null
          points: number | null
          type: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          lead_id: string
          metadata?: Json | null
          points?: number | null
          type: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          lead_id?: string
          metadata?: Json | null
          points?: number | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_email_blast_recipients: {
        Row: {
          blast_id: string
          created_at: string
          email: string
          exclusion_reason: string | null
          id: number
          lead_id: string | null
          status: string
        }
        Insert: {
          blast_id: string
          created_at?: string
          email: string
          exclusion_reason?: string | null
          id?: never
          lead_id?: string | null
          status?: string
        }
        Update: {
          blast_id?: string
          created_at?: string
          email?: string
          exclusion_reason?: string | null
          id?: never
          lead_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_email_blast_recipients_blast_id_fkey"
            columns: ["blast_id"]
            isOneToOne: false
            referencedRelation: "lead_email_blasts"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_email_blasts: {
        Row: {
          body_html: string
          created_at: string
          created_by: string | null
          excluded_revoked: number
          excluded_unsubscribed: number
          id: string
          segment: Json
          sent_count: number
          status: string
          subject: string
          targeted_count: number
        }
        Insert: {
          body_html: string
          created_at?: string
          created_by?: string | null
          excluded_revoked?: number
          excluded_unsubscribed?: number
          id?: string
          segment?: Json
          sent_count?: number
          status?: string
          subject: string
          targeted_count?: number
        }
        Update: {
          body_html?: string
          created_at?: string
          created_by?: string | null
          excluded_revoked?: number
          excluded_unsubscribed?: number
          id?: string
          segment?: Json
          sent_count?: number
          status?: string
          subject?: string
          targeted_count?: number
        }
        Relationships: []
      }
      leads: {
        Row: {
          ai_qualified_at: string | null
          ai_summary: string | null
          ai_summary_at: string | null
          ai_summary_basis: Json | null
          assigned_to: string | null
          company_id: string | null
          converted_at: string | null
          created_at: string
          created_by: string | null
          created_by_agent: string | null
          email: string
          email_confidence: number | null
          email_provenance: Json | null
          email_status: string | null
          first_utm_campaign: string | null
          first_utm_medium: string | null
          first_utm_source: string | null
          id: string
          last_utm_campaign: string | null
          last_utm_medium: string | null
          last_utm_source: string | null
          lost_note: string | null
          lost_reason: string | null
          name: string | null
          needs_review: boolean | null
          partner_id: string | null
          phone: string | null
          score: number | null
          source: string
          source_id: string | null
          stage_id: string | null
          status: Database["public"]["Enums"]["lead_status"]
          tags: string[]
          updated_at: string
          updated_by_agent: string | null
        }
        Insert: {
          ai_qualified_at?: string | null
          ai_summary?: string | null
          ai_summary_at?: string | null
          ai_summary_basis?: Json | null
          assigned_to?: string | null
          company_id?: string | null
          converted_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_agent?: string | null
          email: string
          email_confidence?: number | null
          email_provenance?: Json | null
          email_status?: string | null
          first_utm_campaign?: string | null
          first_utm_medium?: string | null
          first_utm_source?: string | null
          id?: string
          last_utm_campaign?: string | null
          last_utm_medium?: string | null
          last_utm_source?: string | null
          lost_note?: string | null
          lost_reason?: string | null
          name?: string | null
          needs_review?: boolean | null
          partner_id?: string | null
          phone?: string | null
          score?: number | null
          source?: string
          source_id?: string | null
          stage_id?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          tags?: string[]
          updated_at?: string
          updated_by_agent?: string | null
        }
        Update: {
          ai_qualified_at?: string | null
          ai_summary?: string | null
          ai_summary_at?: string | null
          ai_summary_basis?: Json | null
          assigned_to?: string | null
          company_id?: string | null
          converted_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_agent?: string | null
          email?: string
          email_confidence?: number | null
          email_provenance?: Json | null
          email_status?: string | null
          first_utm_campaign?: string | null
          first_utm_medium?: string | null
          first_utm_source?: string | null
          id?: string
          last_utm_campaign?: string | null
          last_utm_medium?: string | null
          last_utm_source?: string | null
          lost_note?: string | null
          lost_reason?: string | null
          name?: string | null
          needs_review?: boolean | null
          partner_id?: string | null
          phone?: string | null
          score?: number | null
          source?: string
          source_id?: string | null
          stage_id?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          tags?: string[]
          updated_at?: string
          updated_by_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_allocations: {
        Row: {
          allocated_days: number
          carried_over_days: number
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          leave_type: string
          notes: string | null
          updated_at: string
          year: number
        }
        Insert: {
          allocated_days?: number
          carried_over_days?: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          leave_type: string
          notes?: string | null
          updated_at?: string
          year: number
        }
        Update: {
          allocated_days?: number
          carried_over_days?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          leave_type?: string
          notes?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "leave_allocations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          created_at: string
          days: number
          employee_id: string
          end_date: string
          id: string
          leave_type: string
          notes: string | null
          payroll_export_id: string | null
          reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          days?: number
          employee_id: string
          end_date: string
          id?: string
          leave_type?: string
          notes?: string | null
          payroll_export_id?: string | null
          reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          days?: number
          employee_id?: string
          end_date?: string
          id?: string
          leave_type?: string
          notes?: string | null
          payroll_export_id?: string | null
          reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_payroll_export_id_fkey"
            columns: ["payroll_export_id"]
            isOneToOne: false
            referencedRelation: "payroll_exports"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_accounts: {
        Row: {
          active: boolean
          created_at: string
          customer_email: string
          customer_id: string | null
          customer_name: string | null
          id: string
          lifetime_points: number
          points_balance: number
          tier: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          customer_email: string
          customer_id?: string | null
          customer_name?: string | null
          id?: string
          lifetime_points?: number
          points_balance?: number
          tier?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          customer_email?: string
          customer_id?: string | null
          customer_name?: string | null
          id?: string
          lifetime_points?: number
          points_balance?: number
          tier?: string
          updated_at?: string
        }
        Relationships: []
      }
      loyalty_transactions: {
        Row: {
          account_id: string
          created_at: string
          id: string
          kind: string
          note: string | null
          points: number
          sale_id: string | null
        }
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          kind: string
          note?: string | null
          points: number
          sale_id?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          points?: number
          sale_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "loyalty_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_transactions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "pos_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_requests: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          duration_minutes: number | null
          equipment_id: string
          id: string
          kind: string
          priority: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          duration_minutes?: number | null
          equipment_id: string
          id?: string
          kind?: string
          priority?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          duration_minutes?: number | null
          equipment_id?: string
          id?: string
          kind?: string
          priority?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_requests_equipment_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_schedules: {
        Row: {
          created_at: string
          equipment_id: string
          id: string
          instructions: string | null
          interval_days: number
          is_active: boolean
          next_due: string
          title: string
        }
        Insert: {
          created_at?: string
          equipment_id: string
          id?: string
          instructions?: string | null
          interval_days: number
          is_active?: boolean
          next_due: string
          title: string
        }
        Update: {
          created_at?: string
          equipment_id?: string
          id?: string
          instructions?: string | null
          interval_days?: number
          is_active?: boolean
          next_due?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_schedules_equipment_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      manufacturing_orders: {
        Row: {
          bom_id: string | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          id: string
          mo_number: string
          notes: string | null
          product_id: string
          quantity: number
          source_id: string | null
          source_type: string
          started_at: string | null
          status: Database["public"]["Enums"]["mo_status"]
          updated_at: string
        }
        Insert: {
          bom_id?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          mo_number: string
          notes?: string | null
          product_id: string
          quantity: number
          source_id?: string | null
          source_type?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["mo_status"]
          updated_at?: string
        }
        Update: {
          bom_id?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          mo_number?: string
          notes?: string | null
          product_id?: string
          quantity?: number
          source_id?: string | null
          source_type?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["mo_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "manufacturing_orders_bom_id_fkey"
            columns: ["bom_id"]
            isOneToOne: false
            referencedRelation: "bom_headers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manufacturing_orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          alt_text: string | null
          bucket: string
          created_at: string
          created_by: string | null
          filename: string
          folder: string
          height: number | null
          id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string
          updated_at: string
          variants: Json
          width: number | null
        }
        Insert: {
          alt_text?: string | null
          bucket?: string
          created_at?: string
          created_by?: string | null
          filename: string
          folder?: string
          height?: number | null
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path: string
          updated_at?: string
          variants?: Json
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          bucket?: string
          created_at?: string
          created_by?: string | null
          filename?: string
          folder?: string
          height?: number | null
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string
          updated_at?: string
          variants?: Json
          width?: number | null
        }
        Relationships: []
      }
      migration_audit_log: {
        Row: {
          completed_at: string | null
          created_at: string
          duration_ms: number | null
          error_message: string | null
          id: string
          metadata: Json
          migration_name: string
          source: string
          sql_checksum: string
          started_at: string
          status: string
          triggered_by: string | null
          triggered_by_label: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          metadata?: Json
          migration_name: string
          source?: string
          sql_checksum: string
          started_at?: string
          status: string
          triggered_by?: string | null
          triggered_by_label?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          metadata?: Json
          migration_name?: string
          source?: string
          sql_checksum?: string
          started_at?: string
          status?: string
          triggered_by?: string | null
          triggered_by_label?: string | null
        }
        Relationships: []
      }
      mo_components: {
        Row: {
          availability: string
          component_product_id: string
          created_at: string
          id: string
          mo_id: string
          qty_consumed: number
          qty_required: number
        }
        Insert: {
          availability?: string
          component_product_id: string
          created_at?: string
          id?: string
          mo_id: string
          qty_consumed?: number
          qty_required: number
        }
        Update: {
          availability?: string
          component_product_id?: string
          created_at?: string
          id?: string
          mo_id?: string
          qty_consumed?: number
          qty_required?: number
        }
        Relationships: [
          {
            foreignKeyName: "mo_components_component_product_id_fkey"
            columns: ["component_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mo_components_mo_id_fkey"
            columns: ["mo_id"]
            isOneToOne: false
            referencedRelation: "manufacturing_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      mo_work_orders: {
        Row: {
          actual_labor_cost_cents: number | null
          actual_minutes: number | null
          completed_at: string | null
          created_at: string
          id: string
          mo_id: string
          name: string
          planned_labor_cost_cents: number
          planned_minutes: number
          routing_operation_id: string | null
          sequence: number
          started_at: string | null
          status: string
          work_center_id: string | null
        }
        Insert: {
          actual_labor_cost_cents?: number | null
          actual_minutes?: number | null
          completed_at?: string | null
          created_at?: string
          id?: string
          mo_id: string
          name: string
          planned_labor_cost_cents?: number
          planned_minutes?: number
          routing_operation_id?: string | null
          sequence?: number
          started_at?: string | null
          status?: string
          work_center_id?: string | null
        }
        Update: {
          actual_labor_cost_cents?: number | null
          actual_minutes?: number | null
          completed_at?: string | null
          created_at?: string
          id?: string
          mo_id?: string
          name?: string
          planned_labor_cost_cents?: number
          planned_minutes?: number
          routing_operation_id?: string | null
          sequence?: number
          started_at?: string | null
          status?: string
          work_center_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mo_work_orders_mo_id_fkey"
            columns: ["mo_id"]
            isOneToOne: false
            referencedRelation: "manufacturing_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mo_work_orders_routing_operation_id_fkey"
            columns: ["routing_operation_id"]
            isOneToOne: false
            referencedRelation: "routing_operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mo_work_orders_work_center_id_fkey"
            columns: ["work_center_id"]
            isOneToOne: false
            referencedRelation: "work_centers"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_deliveries: {
        Row: {
          claimed_at: string
          error_message: string | null
          id: string
          newsletter_id: string
          recipient_email: string
          sent_at: string | null
          status: string
        }
        Insert: {
          claimed_at?: string
          error_message?: string | null
          id?: string
          newsletter_id: string
          recipient_email: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          claimed_at?: string
          error_message?: string | null
          id?: string
          newsletter_id?: string
          recipient_email?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_deliveries_newsletter_id_fkey"
            columns: ["newsletter_id"]
            isOneToOne: false
            referencedRelation: "newsletters"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_email_opens: {
        Row: {
          created_at: string
          id: string
          ip_address: string | null
          newsletter_id: string
          opened_at: string | null
          opens_count: number
          recipient_email: string
          tracking_id: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          ip_address?: string | null
          newsletter_id: string
          opened_at?: string | null
          opens_count?: number
          recipient_email: string
          tracking_id?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ip_address?: string | null
          newsletter_id?: string
          opened_at?: string | null
          opens_count?: number
          recipient_email?: string
          tracking_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_email_opens_newsletter_id_fkey"
            columns: ["newsletter_id"]
            isOneToOne: false
            referencedRelation: "newsletters"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_link_clicks: {
        Row: {
          click_count: number
          clicked_at: string | null
          created_at: string
          id: string
          ip_address: string | null
          link_id: string
          newsletter_id: string
          original_url: string
          recipient_email: string
          user_agent: string | null
        }
        Insert: {
          click_count?: number
          clicked_at?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          link_id?: string
          newsletter_id: string
          original_url: string
          recipient_email: string
          user_agent?: string | null
        }
        Update: {
          click_count?: number
          clicked_at?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          link_id?: string
          newsletter_id?: string
          original_url?: string
          recipient_email?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_link_clicks_newsletter_id_fkey"
            columns: ["newsletter_id"]
            isOneToOne: false
            referencedRelation: "newsletters"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          confirmation_token: string | null
          confirmed_at: string | null
          created_at: string
          email: string
          id: string
          metadata: Json | null
          name: string | null
          preferences: Json | null
          status: string
          unsubscribed_at: string | null
          updated_at: string
        }
        Insert: {
          confirmation_token?: string | null
          confirmed_at?: string | null
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          name?: string | null
          preferences?: Json | null
          status?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Update: {
          confirmation_token?: string | null
          confirmed_at?: string | null
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          name?: string | null
          preferences?: Json | null
          status?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      newsletters: {
        Row: {
          click_count: number | null
          content_html: string | null
          content_json: Json | null
          created_at: string
          created_by: string | null
          id: string
          open_count: number | null
          scheduled_at: string | null
          sent_at: string | null
          sent_count: number | null
          status: string
          subject: string
          unique_clicks: number | null
          unique_opens: number | null
          updated_at: string
        }
        Insert: {
          click_count?: number | null
          content_html?: string | null
          content_json?: Json | null
          created_at?: string
          created_by?: string | null
          id?: string
          open_count?: number | null
          scheduled_at?: string | null
          sent_at?: string | null
          sent_count?: number | null
          status?: string
          subject: string
          unique_clicks?: number | null
          unique_opens?: number | null
          updated_at?: string
        }
        Update: {
          click_count?: number | null
          content_html?: string | null
          content_json?: Json | null
          created_at?: string
          created_by?: string | null
          id?: string
          open_count?: number | null
          scheduled_at?: string | null
          sent_at?: string | null
          sent_count?: number | null
          status?: string
          subject?: string
          unique_clicks?: number | null
          unique_opens?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      onboarding_checklists: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          items: Json
          title: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          items?: Json
          title?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          items?: Json
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_checklists_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_templates: {
        Row: {
          created_at: string
          created_by: string | null
          department: string | null
          description: string | null
          employment_type: string | null
          id: string
          is_active: boolean
          is_default: boolean
          items: Json
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          employment_type?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          items?: Json
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          employment_type?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          items?: Json
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      one_on_ones: {
        Row: {
          action_items: Json
          agenda: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          duration_minutes: number
          employee_id: string
          employee_mood: string | null
          id: string
          manager_id: string
          notes: string | null
          scheduled_at: string
          status: string
          updated_at: string
        }
        Insert: {
          action_items?: Json
          agenda?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          employee_id: string
          employee_mood?: string | null
          id?: string
          manager_id: string
          notes?: string | null
          scheduled_at: string
          status?: string
          updated_at?: string
        }
        Update: {
          action_items?: Json
          agenda?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          employee_id?: string
          employee_mood?: string | null
          id?: string
          manager_id?: string
          notes?: string | null
          scheduled_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "one_on_ones_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "one_on_ones_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      opening_balances: {
        Row: {
          account_code: string
          account_name: string
          amount_cents: number
          balance_type: string
          created_at: string
          fiscal_year: number
          id: string
          locale: string
          updated_at: string
        }
        Insert: {
          account_code: string
          account_name: string
          amount_cents?: number
          balance_type?: string
          created_at?: string
          fiscal_year?: number
          id?: string
          locale?: string
          updated_at?: string
        }
        Update: {
          account_code?: string
          account_name?: string
          amount_cents?: number
          balance_type?: string
          created_at?: string
          fiscal_year?: number
          id?: string
          locale?: string
          updated_at?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          price_cents: number
          product_id: string | null
          product_name: string
          qty_fulfilled: number
          quantity: number
          tax_rate_pct: number | null
          variant_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          price_cents: number
          product_id?: string | null
          product_name: string
          qty_fulfilled?: number
          quantity?: number
          tax_rate_pct?: number | null
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          price_cents?: number
          product_id?: string | null
          product_name?: string
          qty_fulfilled?: number
          quantity?: number
          tax_rate_pct?: number | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          company_id: string | null
          confirmation_sent_at: string | null
          created_at: string
          currency: string
          customer_email: string
          customer_name: string | null
          delivered_at: string | null
          discount_cents: number | null
          discount_code: string | null
          discount_code_id: string | null
          exchange_rate: number
          first_utm_campaign: string | null
          first_utm_medium: string | null
          first_utm_source: string | null
          fulfillment_notes: string | null
          fulfillment_status: string
          id: string
          last_utm_campaign: string | null
          last_utm_medium: string | null
          last_utm_source: string | null
          metadata: Json | null
          packed_at: string | null
          partner_id: string | null
          partner_invoice_id: string | null
          partner_shipping_id: string | null
          picked_at: string | null
          quote_id: string | null
          shipped_at: string | null
          shipping_address_line1: string | null
          shipping_address_line2: string | null
          shipping_city: string | null
          shipping_cost_cents: number | null
          shipping_country: string | null
          shipping_method: string | null
          shipping_name: string | null
          shipping_phone: string | null
          shipping_postal_code: string | null
          status: string
          stripe_checkout_id: string | null
          stripe_payment_intent: string | null
          total_cents: number
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          currency?: string
          customer_email: string
          customer_name?: string | null
          delivered_at?: string | null
          discount_cents?: number | null
          discount_code?: string | null
          discount_code_id?: string | null
          exchange_rate?: number
          first_utm_campaign?: string | null
          first_utm_medium?: string | null
          first_utm_source?: string | null
          fulfillment_notes?: string | null
          fulfillment_status?: string
          id?: string
          last_utm_campaign?: string | null
          last_utm_medium?: string | null
          last_utm_source?: string | null
          metadata?: Json | null
          packed_at?: string | null
          partner_id?: string | null
          partner_invoice_id?: string | null
          partner_shipping_id?: string | null
          picked_at?: string | null
          quote_id?: string | null
          shipped_at?: string | null
          shipping_address_line1?: string | null
          shipping_address_line2?: string | null
          shipping_city?: string | null
          shipping_cost_cents?: number | null
          shipping_country?: string | null
          shipping_method?: string | null
          shipping_name?: string | null
          shipping_phone?: string | null
          shipping_postal_code?: string | null
          status?: string
          stripe_checkout_id?: string | null
          stripe_payment_intent?: string | null
          total_cents: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          currency?: string
          customer_email?: string
          customer_name?: string | null
          delivered_at?: string | null
          discount_cents?: number | null
          discount_code?: string | null
          discount_code_id?: string | null
          exchange_rate?: number
          first_utm_campaign?: string | null
          first_utm_medium?: string | null
          first_utm_source?: string | null
          fulfillment_notes?: string | null
          fulfillment_status?: string
          id?: string
          last_utm_campaign?: string | null
          last_utm_medium?: string | null
          last_utm_source?: string | null
          metadata?: Json | null
          packed_at?: string | null
          partner_id?: string | null
          partner_invoice_id?: string | null
          partner_shipping_id?: string | null
          picked_at?: string | null
          quote_id?: string | null
          shipped_at?: string | null
          shipping_address_line1?: string | null
          shipping_address_line2?: string | null
          shipping_city?: string | null
          shipping_cost_cents?: number | null
          shipping_country?: string | null
          shipping_method?: string | null
          shipping_name?: string | null
          shipping_phone?: string | null
          shipping_postal_code?: string | null
          status?: string
          stripe_checkout_id?: string | null
          stripe_payment_intent?: string | null
          total_cents?: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_discount_code_id_fkey"
            columns: ["discount_code_id"]
            isOneToOne: false
            referencedRelation: "discount_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      outbound_communications: {
        Row: {
          body_html: string | null
          body_text: string | null
          channel: string
          created_at: string
          direction: string
          error_message: string | null
          id: string
          in_reply_to: string | null
          message_id_header: string | null
          metadata: Json
          provider: string | null
          recipient: string
          related_entity_id: string | null
          related_entity_type: string | null
          sender: string | null
          sent_at: string | null
          simulated: boolean
          source: string | null
          status: string
          subject: string | null
          thread_id: string | null
        }
        Insert: {
          body_html?: string | null
          body_text?: string | null
          channel: string
          created_at?: string
          direction?: string
          error_message?: string | null
          id?: string
          in_reply_to?: string | null
          message_id_header?: string | null
          metadata?: Json
          provider?: string | null
          recipient: string
          related_entity_id?: string | null
          related_entity_type?: string | null
          sender?: string | null
          sent_at?: string | null
          simulated?: boolean
          source?: string | null
          status: string
          subject?: string | null
          thread_id?: string | null
        }
        Update: {
          body_html?: string | null
          body_text?: string | null
          channel?: string
          created_at?: string
          direction?: string
          error_message?: string | null
          id?: string
          in_reply_to?: string | null
          message_id_header?: string | null
          metadata?: Json
          provider?: string | null
          recipient?: string
          related_entity_id?: string | null
          related_entity_type?: string | null
          sender?: string | null
          sent_at?: string | null
          simulated?: boolean
          source?: string | null
          status?: string
          subject?: string | null
          thread_id?: string | null
        }
        Relationships: []
      }
      outreach_country_policy: {
        Row: {
          country_code: string
          country_name: string
          note: string | null
          policy: string
          updated_at: string
        }
        Insert: {
          country_code: string
          country_name: string
          note?: string | null
          policy: string
          updated_at?: string
        }
        Update: {
          country_code?: string
          country_name?: string
          note?: string | null
          policy?: string
          updated_at?: string
        }
        Relationships: []
      }
      ownership_delegations: {
        Row: {
          created_at: string
          created_by: string | null
          ends_on: string
          from_user: string
          id: string
          note: string | null
          starts_on: string
          to_user: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_on: string
          from_user: string
          id?: string
          note?: string | null
          starts_on: string
          to_user: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_on?: string
          from_user?: string
          id?: string
          note?: string | null
          starts_on?: string
          to_user?: string
        }
        Relationships: []
      }
      page_experiment_events: {
        Row: {
          created_at: string
          event_type: string
          experiment_id: string
          id: number
          variant: string
          visitor_id: string | null
        }
        Insert: {
          created_at?: string
          event_type: string
          experiment_id: string
          id?: never
          variant: string
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          experiment_id?: string
          id?: never
          variant?: string
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "page_experiment_events_experiment_id_fkey"
            columns: ["experiment_id"]
            isOneToOne: false
            referencedRelation: "page_experiments"
            referencedColumns: ["id"]
          },
        ]
      }
      page_experiments: {
        Row: {
          created_at: string
          created_by: string | null
          goal: string | null
          id: string
          name: string
          page_id: string
          started_at: string | null
          status: string
          stopped_at: string | null
          traffic_split: number
          updated_at: string
          variant_page_id: string
          winner: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          goal?: string | null
          id?: string
          name: string
          page_id: string
          started_at?: string | null
          status?: string
          stopped_at?: string | null
          traffic_split?: number
          updated_at?: string
          variant_page_id: string
          winner?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          goal?: string | null
          id?: string
          name?: string
          page_id?: string
          started_at?: string | null
          status?: string
          stopped_at?: string | null
          traffic_split?: number
          updated_at?: string
          variant_page_id?: string
          winner?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "page_experiments_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "page_experiments_variant_page_id_fkey"
            columns: ["variant_page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      page_redirects: {
        Row: {
          created_at: string
          created_by: string | null
          from_path: string
          hit_count: number
          id: string
          is_active: boolean
          last_hit_at: string | null
          note: string | null
          status_code: number
          to_path: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          from_path: string
          hit_count?: number
          id?: string
          is_active?: boolean
          last_hit_at?: string | null
          note?: string | null
          status_code?: number
          to_path: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          from_path?: string
          hit_count?: number
          id?: string
          is_active?: boolean
          last_hit_at?: string | null
          note?: string | null
          status_code?: number
          to_path?: string
          updated_at?: string
        }
        Relationships: []
      }
      page_versions: {
        Row: {
          content_json: Json
          created_at: string
          created_by: string | null
          id: string
          meta_json: Json | null
          page_id: string
          title: string
        }
        Insert: {
          content_json: Json
          created_at?: string
          created_by?: string | null
          id?: string
          meta_json?: Json | null
          page_id: string
          title: string
        }
        Update: {
          content_json?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          meta_json?: Json | null
          page_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_versions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      page_views: {
        Row: {
          browser: string | null
          city: string | null
          country: string | null
          created_at: string
          device_type: string | null
          id: string
          ip_address: string | null
          landing_url: string | null
          lead_id: string | null
          page_id: string | null
          page_slug: string
          page_title: string | null
          referrer: string | null
          session_id: string | null
          user_agent: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          visitor_id: string | null
        }
        Insert: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          id?: string
          ip_address?: string | null
          landing_url?: string | null
          lead_id?: string | null
          page_id?: string | null
          page_slug: string
          page_title?: string | null
          referrer?: string | null
          session_id?: string | null
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          visitor_id?: string | null
        }
        Update: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          id?: string
          ip_address?: string | null
          landing_url?: string | null
          lead_id?: string | null
          page_id?: string | null
          page_slug?: string
          page_title?: string | null
          referrer?: string | null
          session_id?: string | null
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "page_views_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "page_views_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      content_translations: {
        Row: {
          coverage: number | null
          created_at: string
          entity: string
          entity_id: string
          locale: string
          slug: string | null
          status: string
          strings: Json
          translated_at: string | null
          translated_by: string | null
          updated_at: string
        }
        Insert: {
          coverage?: number | null
          created_at?: string
          entity: string
          entity_id: string
          locale: string
          slug?: string | null
          status?: string
          strings?: Json
          translated_at?: string | null
          translated_by?: string | null
          updated_at?: string
        }
        Update: {
          coverage?: number | null
          created_at?: string
          entity?: string
          entity_id?: string
          locale?: string
          slug?: string | null
          status?: string
          strings?: Json
          translated_at?: string | null
          translated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      page_translations: {
        Row: {
          coverage: number | null
          created_at: string
          locale: string
          page_id: string
          slug: string | null
          status: string
          strings: Json
          translated_at: string | null
          translated_by: string | null
          updated_at: string
        }
        Insert: {
          coverage?: number | null
          created_at?: string
          locale: string
          page_id: string
          slug?: string | null
          status?: string
          strings?: Json
          translated_at?: string | null
          translated_by?: string | null
          updated_at?: string
        }
        Update: {
          coverage?: number | null
          created_at?: string
          locale?: string
          page_id?: string
          slug?: string | null
          status?: string
          strings?: Json
          translated_at?: string | null
          translated_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_translations_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      pages: {
        Row: {
          content_json: Json | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          id: string
          locale: string
          menu_order: number
          meta_json: Json | null
          scheduled_at: string | null
          show_in_menu: boolean
          slug: string
          status: Database["public"]["Enums"]["page_status"]
          title: string
          translation_group_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          content_json?: Json | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          locale?: string
          menu_order?: number
          meta_json?: Json | null
          scheduled_at?: string | null
          show_in_menu?: boolean
          slug: string
          status?: Database["public"]["Enums"]["page_status"]
          title: string
          translation_group_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content_json?: Json | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          locale?: string
          menu_order?: number
          meta_json?: Json | null
          scheduled_at?: string | null
          show_in_menu?: boolean
          slug?: string
          status?: Database["public"]["Enums"]["page_status"]
          title?: string
          translation_group_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      partner_bank_accounts: {
        Row: {
          acc_holder_name: string | null
          acc_number: string
          active: boolean
          allow_out_payment: boolean
          bank_name: string | null
          bic: string | null
          created_at: string
          currency: string | null
          id: string
          partner_id: string
          sanitized_acc_number: string | null
          sequence: number
          updated_at: string
        }
        Insert: {
          acc_holder_name?: string | null
          acc_number: string
          active?: boolean
          allow_out_payment?: boolean
          bank_name?: string | null
          bic?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          partner_id: string
          sanitized_acc_number?: string | null
          sequence?: number
          updated_at?: string
        }
        Update: {
          acc_holder_name?: string | null
          acc_number?: string
          active?: boolean
          allow_out_payment?: boolean
          bank_name?: string | null
          bic?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          partner_id?: string
          sanitized_acc_number?: string | null
          sequence?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_bank_accounts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_bank_accounts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_bank_accounts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_bank_accounts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_titles: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          sequence: number
          shortcut: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          sequence?: number
          shortcut?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          sequence?: number
          shortcut?: string | null
        }
        Relationships: []
      }
      partners: {
        Row: {
          active: boolean
          city: string | null
          commercial_partner_id: string
          company_registry: string | null
          country_code: string | null
          created_at: string
          credit_limit_cents: number | null
          currency: string | null
          customer_rank: number
          email: string | null
          fiscal_position_id: string | null
          id: string
          is_company: boolean
          lang: string | null
          name: string
          notes: string | null
          parent_id: string | null
          payment_terms: string | null
          phone: string | null
          postal_code: string | null
          source_company_id: string | null
          source_lead_id: string | null
          source_vendor_id: string | null
          street: string | null
          street2: string | null
          supplier_rank: number
          title_id: string | null
          type: string
          tz: string | null
          updated_at: string
          vat: string | null
          website: string | null
        }
        Insert: {
          active?: boolean
          city?: string | null
          commercial_partner_id: string
          company_registry?: string | null
          country_code?: string | null
          created_at?: string
          credit_limit_cents?: number | null
          currency?: string | null
          customer_rank?: number
          email?: string | null
          fiscal_position_id?: string | null
          id?: string
          is_company?: boolean
          lang?: string | null
          name: string
          notes?: string | null
          parent_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          source_company_id?: string | null
          source_lead_id?: string | null
          source_vendor_id?: string | null
          street?: string | null
          street2?: string | null
          supplier_rank?: number
          title_id?: string | null
          type?: string
          tz?: string | null
          updated_at?: string
          vat?: string | null
          website?: string | null
        }
        Update: {
          active?: boolean
          city?: string | null
          commercial_partner_id?: string
          company_registry?: string | null
          country_code?: string | null
          created_at?: string
          credit_limit_cents?: number | null
          currency?: string | null
          customer_rank?: number
          email?: string | null
          fiscal_position_id?: string | null
          id?: string
          is_company?: boolean
          lang?: string | null
          name?: string
          notes?: string | null
          parent_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          source_company_id?: string | null
          source_lead_id?: string | null
          source_vendor_id?: string | null
          street?: string | null
          street2?: string | null
          supplier_rank?: number
          title_id?: string | null
          type?: string
          tz?: string | null
          updated_at?: string
          vat?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_fiscal_position_id_fkey"
            columns: ["fiscal_position_id"]
            isOneToOne: false
            referencedRelation: "fiscal_positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_company_id_fkey"
            columns: ["source_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_lead_id_fkey"
            columns: ["source_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_vendor_id_fkey"
            columns: ["source_vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "partners_source_vendor_id_fkey"
            columns: ["source_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "partner_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_reconciliations: {
        Row: {
          created_at: string
          currency: string
          id: string
          invoice_id: string
          invoice_total_cents: number
          journal_entry_id: string | null
          notes: string | null
          reconciled_amount_cents: number
          reconciled_at: string
          reconciled_by: string | null
          reversal_journal_entry_id: string | null
          reversal_reason: string | null
          reversed_at: string | null
          reversed_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          currency?: string
          id?: string
          invoice_id: string
          invoice_total_cents: number
          journal_entry_id?: string | null
          notes?: string | null
          reconciled_amount_cents?: number
          reconciled_at?: string
          reconciled_by?: string | null
          reversal_journal_entry_id?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          invoice_id?: string
          invoice_total_cents?: number
          journal_entry_id?: string | null
          notes?: string | null
          reconciled_amount_cents?: number
          reconciled_at?: string
          reconciled_by?: string | null
          reversal_journal_entry_id?: string | null
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_reconciliations_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_reconciliations_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_reconciliations_reversal_journal_entry_id_fkey"
            columns: ["reversal_journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_components: {
        Row: {
          active: boolean
          amount_cents: number
          component_type: string
          created_at: string
          employee_id: string
          id: string
          label: string
          recurring: boolean
          taxable: boolean
        }
        Insert: {
          active?: boolean
          amount_cents?: number
          component_type: string
          created_at?: string
          employee_id: string
          id?: string
          label: string
          recurring?: boolean
          taxable?: boolean
        }
        Update: {
          active?: boolean
          amount_cents?: number
          component_type?: string
          created_at?: string
          employee_id?: string
          id?: string
          label?: string
          recurring?: boolean
          taxable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "payroll_components_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_country_profiles: {
        Row: {
          country_code: string
          created_at: string
          currency: string
          default_tax_pct: number
          employer_social_pct: number
          name: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          country_code: string
          created_at?: string
          currency?: string
          default_tax_pct: number
          employer_social_pct: number
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          country_code?: string
          created_at?: string
          currency?: string
          default_tax_pct?: number
          employer_social_pct?: number
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      payroll_export_lines: {
        Row: {
          created_at: string
          employee_email: string | null
          employee_id: string
          employee_name: string
          expense_count: number
          expense_ids: string[]
          expense_reimbursement_cents: number
          export_id: string
          id: string
          leave_request_ids: string[]
          other_leave_days: number
          parental_days: number
          personal_number: string | null
          representation_cents: number
          sick_days: number
          vacation_days: number
        }
        Insert: {
          created_at?: string
          employee_email?: string | null
          employee_id: string
          employee_name: string
          expense_count?: number
          expense_ids?: string[]
          expense_reimbursement_cents?: number
          export_id: string
          id?: string
          leave_request_ids?: string[]
          other_leave_days?: number
          parental_days?: number
          personal_number?: string | null
          representation_cents?: number
          sick_days?: number
          vacation_days?: number
        }
        Update: {
          created_at?: string
          employee_email?: string | null
          employee_id?: string
          employee_name?: string
          expense_count?: number
          expense_ids?: string[]
          expense_reimbursement_cents?: number
          export_id?: string
          id?: string
          leave_request_ids?: string[]
          other_leave_days?: number
          parental_days?: number
          personal_number?: string | null
          representation_cents?: number
          sick_days?: number
          vacation_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_export_lines_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_export_lines_export_id_fkey"
            columns: ["export_id"]
            isOneToOne: false
            referencedRelation: "payroll_exports"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_exports: {
        Row: {
          created_at: string
          csv_content: string | null
          currency: string
          format: string
          generated_at: string | null
          generated_by: string | null
          id: string
          locked_at: string | null
          notes: string | null
          paxml_content: string | null
          period_month: number
          period_year: number
          status: string
          total_employees: number
          total_expense_cents: number
          total_leave_days: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          csv_content?: string | null
          currency?: string
          format?: string
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          locked_at?: string | null
          notes?: string | null
          paxml_content?: string | null
          period_month: number
          period_year: number
          status?: string
          total_employees?: number
          total_expense_cents?: number
          total_leave_days?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          csv_content?: string | null
          currency?: string
          format?: string
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          locked_at?: string | null
          notes?: string | null
          paxml_content?: string | null
          period_month?: number
          period_year?: number
          status?: string
          total_employees?: number
          total_expense_cents?: number
          total_leave_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      payroll_lines: {
        Row: {
          advance_deduction_cents: number
          benefits_cents: number
          components: Json
          created_at: string
          deductions_cents: number
          employee_id: string
          gross_cents: number
          id: string
          net_cents: number
          overtime_hours: number
          overtime_pay_cents: number
          pension_employee_cents: number
          pension_employer_cents: number
          run_id: string
          sick_days: number
          sick_deduction_cents: number
          sick_pay_cents: number
          social_fee_cents: number
          tax_cents: number
          tax_correction_cents: number
          taxable_cents: number
        }
        Insert: {
          advance_deduction_cents?: number
          benefits_cents?: number
          components?: Json
          created_at?: string
          deductions_cents?: number
          employee_id: string
          gross_cents?: number
          id?: string
          net_cents?: number
          overtime_hours?: number
          overtime_pay_cents?: number
          pension_employee_cents?: number
          pension_employer_cents?: number
          run_id: string
          sick_days?: number
          sick_deduction_cents?: number
          sick_pay_cents?: number
          social_fee_cents?: number
          tax_cents?: number
          tax_correction_cents?: number
          taxable_cents?: number
        }
        Update: {
          advance_deduction_cents?: number
          benefits_cents?: number
          components?: Json
          created_at?: string
          deductions_cents?: number
          employee_id?: string
          gross_cents?: number
          id?: string
          net_cents?: number
          overtime_hours?: number
          overtime_pay_cents?: number
          pension_employee_cents?: number
          pension_employer_cents?: number
          run_id?: string
          sick_days?: number
          sick_deduction_cents?: number
          sick_pay_cents?: number
          social_fee_cents?: number
          tax_cents?: number
          tax_correction_cents?: number
          taxable_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_lines_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_lines_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          approval_journal_id: string | null
          approved_at: string | null
          created_at: string
          id: string
          notes: string | null
          paid_at: string | null
          payment_journal_id: string | null
          period_date: string
          status: string
          total_advances_cents: number
          total_gross_cents: number
          total_net_cents: number
          total_pension_employee_cents: number
          total_pension_employer_cents: number
          total_social_fee_cents: number
          total_tax_cents: number
        }
        Insert: {
          approval_journal_id?: string | null
          approved_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          payment_journal_id?: string | null
          period_date: string
          status?: string
          total_advances_cents?: number
          total_gross_cents?: number
          total_net_cents?: number
          total_pension_employee_cents?: number
          total_pension_employer_cents?: number
          total_social_fee_cents?: number
          total_tax_cents?: number
        }
        Update: {
          approval_journal_id?: string | null
          approved_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          payment_journal_id?: string | null
          period_date?: string
          status?: string
          total_advances_cents?: number
          total_gross_cents?: number
          total_net_cents?: number
          total_pension_employee_cents?: number
          total_pension_employer_cents?: number
          total_social_fee_cents?: number
          total_tax_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_runs_approval_journal_id_fkey"
            columns: ["approval_journal_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_runs_payment_journal_id_fkey"
            columns: ["payment_journal_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      peer_invitations: {
        Row: {
          created_at: string
          id: string
          invitee_name: string
          invitee_peer_id: string
          invitee_url: string | null
          inviter_peer_id: string | null
          metadata: Json
          reason: string | null
          toolset_groups: string[]
        }
        Insert: {
          created_at?: string
          id?: string
          invitee_name: string
          invitee_peer_id: string
          invitee_url?: string | null
          inviter_peer_id?: string | null
          metadata?: Json
          reason?: string | null
          toolset_groups?: string[]
        }
        Update: {
          created_at?: string
          id?: string
          invitee_name?: string
          invitee_peer_id?: string
          invitee_url?: string | null
          inviter_peer_id?: string | null
          metadata?: Json
          reason?: string | null
          toolset_groups?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "peer_invitations_invitee_peer_id_fkey"
            columns: ["invitee_peer_id"]
            isOneToOne: false
            referencedRelation: "a2a_peers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peer_invitations_inviter_peer_id_fkey"
            columns: ["inviter_peer_id"]
            isOneToOne: false
            referencedRelation: "a2a_peers"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_operations: {
        Row: {
          args: Json
          conversation_id: string | null
          created_at: string
          created_by_agent: string | null
          created_by_user_id: string | null
          executed_at: string | null
          execution_result: Json | null
          expires_at: string
          id: string
          period_status: string | null
          preview: Json
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          risk_level: string
          skill_id: string | null
          skill_name: string
          status: string
          updated_at: string
        }
        Insert: {
          args?: Json
          conversation_id?: string | null
          created_at?: string
          created_by_agent?: string | null
          created_by_user_id?: string | null
          executed_at?: string | null
          execution_result?: Json | null
          expires_at?: string
          id?: string
          period_status?: string | null
          preview?: Json
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          risk_level?: string
          skill_id?: string | null
          skill_name: string
          status?: string
          updated_at?: string
        }
        Update: {
          args?: Json
          conversation_id?: string | null
          created_at?: string
          created_by_agent?: string | null
          created_by_user_id?: string | null
          executed_at?: string | null
          execution_result?: Json | null
          expires_at?: string
          id?: string
          period_status?: string | null
          preview?: Json
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          risk_level?: string
          skill_id?: string | null
          skill_name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_operations_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "agent_skills"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_goals: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          employee_id: string
          id: string
          progress_pct: number
          status: string
          target_date: string | null
          title: string
          updated_at: string
          weight: number
        }
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id: string
          id?: string
          progress_pct?: number
          status?: string
          target_date?: string | null
          title: string
          updated_at?: string
          weight?: number
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id?: string
          id?: string
          progress_pct?: number
          status?: string
          target_date?: string | null
          title?: string
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "performance_goals_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_reviews: {
        Row: {
          achievements: string | null
          acknowledged_at: string | null
          areas_of_improvement: string | null
          created_at: string
          employee_comments: string | null
          employee_id: string
          goals_next_period: string | null
          id: string
          manager_comments: string | null
          overall_rating: number | null
          period_end: string
          period_start: string
          period_type: string
          promotion_recommended: boolean
          reviewer_id: string | null
          salary_adjustment_pct: number | null
          status: string
          updated_at: string
        }
        Insert: {
          achievements?: string | null
          acknowledged_at?: string | null
          areas_of_improvement?: string | null
          created_at?: string
          employee_comments?: string | null
          employee_id: string
          goals_next_period?: string | null
          id?: string
          manager_comments?: string | null
          overall_rating?: number | null
          period_end: string
          period_start: string
          period_type?: string
          promotion_recommended?: boolean
          reviewer_id?: string | null
          salary_adjustment_pct?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          achievements?: string | null
          acknowledged_at?: string | null
          areas_of_improvement?: string | null
          created_at?: string
          employee_comments?: string | null
          employee_id?: string
          goals_next_period?: string | null
          id?: string
          manager_comments?: string | null
          overall_rating?: number | null
          period_end?: string
          period_start?: string
          period_type?: string
          promotion_recommended?: boolean
          reviewer_id?: string | null
          salary_adjustment_pct?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "performance_reviews_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      petty_cash_counts: {
        Row: {
          book_balance_cents: number
          cash_account_code: string
          count_date: string
          counted_by: string | null
          counted_cents: number
          created_at: string
          currency: string
          diff_account_code: string | null
          difference_cents: number
          id: string
          journal_entry_id: string | null
          notes: string | null
        }
        Insert: {
          book_balance_cents: number
          cash_account_code: string
          count_date?: string
          counted_by?: string | null
          counted_cents: number
          created_at?: string
          currency?: string
          diff_account_code?: string | null
          difference_cents: number
          id?: string
          journal_entry_id?: string | null
          notes?: string | null
        }
        Update: {
          book_balance_cents?: number
          cash_account_code?: string
          count_date?: string
          counted_by?: string | null
          counted_cents?: number
          created_at?: string
          currency?: string
          diff_account_code?: string | null
          difference_cents?: number
          id?: string
          journal_entry_id?: string | null
          notes?: string | null
        }
        Relationships: []
      }
      picking_lines: {
        Row: {
          created_at: string
          id: string
          lot_id: string | null
          notes: string | null
          picked_at: string | null
          picked_by: string | null
          picking_order_id: string
          product_id: string | null
          product_name: string
          product_sku: string | null
          qty_picked: number
          qty_requested: number
          reservation_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          lot_id?: string | null
          notes?: string | null
          picked_at?: string | null
          picked_by?: string | null
          picking_order_id: string
          product_id?: string | null
          product_name: string
          product_sku?: string | null
          qty_picked?: number
          qty_requested: number
          reservation_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          lot_id?: string | null
          notes?: string | null
          picked_at?: string | null
          picked_by?: string | null
          picking_order_id?: string
          product_id?: string | null
          product_name?: string
          product_sku?: string | null
          qty_picked?: number
          qty_requested?: number
          reservation_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "picking_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "stock_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "picking_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_lots"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "picking_lines_picking_order_id_fkey"
            columns: ["picking_order_id"]
            isOneToOne: false
            referencedRelation: "picking_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "picking_lines_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "stock_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      picking_orders: {
        Row: {
          allocated_at: string | null
          assigned_to: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          carrier: string | null
          carrier_id: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          order_id: string | null
          picked_at: string | null
          picking_number: string
          ship_to_address: Json | null
          ship_to_name: string | null
          shipped_at: string | null
          source_location_id: string | null
          status: string
          tracking_number: string | null
          updated_at: string
        }
        Insert: {
          allocated_at?: string | null
          assigned_to?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          carrier?: string | null
          carrier_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          order_id?: string | null
          picked_at?: string | null
          picking_number?: string
          ship_to_address?: Json | null
          ship_to_name?: string | null
          shipped_at?: string | null
          source_location_id?: string | null
          status?: string
          tracking_number?: string | null
          updated_at?: string
        }
        Update: {
          allocated_at?: string | null
          assigned_to?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          carrier?: string | null
          carrier_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          order_id?: string | null
          picked_at?: string | null
          picking_number?: string
          ship_to_address?: Json | null
          ship_to_name?: string | null
          shipped_at?: string | null
          source_location_id?: string | null
          status?: string
          tracking_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "picking_orders_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "picking_orders_source_location_id_fkey"
            columns: ["source_location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          created_at: string
          entity_type: string
          fold: boolean
          id: string
          is_active: boolean
          is_lost: boolean
          is_won: boolean
          key: string
          name: string
          probability: number | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          entity_type: string
          fold?: boolean
          id?: string
          is_active?: boolean
          is_lost?: boolean
          is_won?: boolean
          key: string
          name: string
          probability?: number | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          entity_type?: string
          fold?: boolean
          id?: string
          is_active?: boolean
          is_lost?: boolean
          is_won?: boolean
          key?: string
          name?: string
          probability?: number | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_dispatch_failures: {
        Row: {
          created_at: string
          entity_id: string | null
          entity_type: string | null
          event_name: string | null
          id: string
          reason: string
          signal_name: string | null
        }
        Insert: {
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          event_name?: string | null
          id?: string
          reason: string
          signal_name?: string | null
        }
        Update: {
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          event_name?: string | null
          id?: string
          reason?: string
          signal_name?: string | null
        }
        Relationships: []
      }
      platform_test_runs: {
        Row: {
          category: string | null
          created_at: string
          duration_ms: number
          error: string | null
          failed: number
          id: string
          module: string | null
          passed: number
          results: Json | null
          run_by: string | null
          scope: string
          skipped: number
          started_at: string
          status: string
          suite_id: string
          suite_title: string | null
          total: number
          triggered_by: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          duration_ms?: number
          error?: string | null
          failed?: number
          id?: string
          module?: string | null
          passed?: number
          results?: Json | null
          run_by?: string | null
          scope: string
          skipped?: number
          started_at?: string
          status: string
          suite_id: string
          suite_title?: string | null
          total?: number
          triggered_by?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          duration_ms?: number
          error?: string | null
          failed?: number
          id?: string
          module?: string | null
          passed?: number
          results?: Json | null
          run_by?: string | null
          scope?: string
          skipped?: number
          started_at?: string
          status?: string
          suite_id?: string
          suite_title?: string | null
          total?: number
          triggered_by?: string
        }
        Relationships: []
      }
      pos_payments: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          metadata: Json
          method: string
          reference: string | null
          sale_id: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          metadata?: Json
          method: string
          reference?: string | null
          sale_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          metadata?: Json
          method?: string
          reference?: string | null
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "pos_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_registers: {
        Row: {
          active: boolean
          created_at: string
          currency: string
          default_tax_rate: number | null
          id: string
          location: string | null
          metadata: Json | null
          name: string
          receipt_footer: string | null
          receipt_header: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          currency?: string
          default_tax_rate?: number | null
          id?: string
          location?: string | null
          metadata?: Json | null
          name: string
          receipt_footer?: string | null
          receipt_header?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          currency?: string
          default_tax_rate?: number | null
          id?: string
          location?: string | null
          metadata?: Json | null
          name?: string
          receipt_footer?: string | null
          receipt_header?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pos_sale_lines: {
        Row: {
          created_at: string
          discount_cents: number
          id: string
          line_total_cents: number
          product_id: string | null
          product_name: string
          quantity: number
          sale_id: string
          sku: string | null
          tax_rate: number | null
          unit_price_cents: number
          variant_id: string | null
        }
        Insert: {
          created_at?: string
          discount_cents?: number
          id?: string
          line_total_cents?: number
          product_id?: string | null
          product_name: string
          quantity?: number
          sale_id: string
          sku?: string | null
          tax_rate?: number | null
          unit_price_cents?: number
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          discount_cents?: number
          id?: string
          line_total_cents?: number
          product_id?: string | null
          product_name?: string
          quantity?: number
          sale_id?: string
          sku?: string | null
          tax_rate?: number | null
          unit_price_cents?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pos_sale_lines_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "pos_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sale_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_sales: {
        Row: {
          cashier_id: string | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_id: string | null
          discount_cents: number
          id: string
          invoice_id: string | null
          metadata: Json | null
          payment_details: Json | null
          payment_method: string
          receipt_number: string | null
          refund_of: string | null
          refund_reason: string | null
          register_id: string
          session_id: string | null
          status: string
          subtotal_cents: number
          table_id: string | null
          tax_cents: number
          tip_cents: number
          total_cents: number
        }
        Insert: {
          cashier_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_id?: string | null
          discount_cents?: number
          id?: string
          invoice_id?: string | null
          metadata?: Json | null
          payment_details?: Json | null
          payment_method?: string
          receipt_number?: string | null
          refund_of?: string | null
          refund_reason?: string | null
          register_id: string
          session_id?: string | null
          status?: string
          subtotal_cents?: number
          table_id?: string | null
          tax_cents?: number
          tip_cents?: number
          total_cents?: number
        }
        Update: {
          cashier_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_id?: string | null
          discount_cents?: number
          id?: string
          invoice_id?: string | null
          metadata?: Json | null
          payment_details?: Json | null
          payment_method?: string
          receipt_number?: string | null
          refund_of?: string | null
          refund_reason?: string | null
          register_id?: string
          session_id?: string | null
          status?: string
          subtotal_cents?: number
          table_id?: string | null
          tax_cents?: number
          tip_cents?: number
          total_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "pos_sales_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sales_refund_of_fkey"
            columns: ["refund_of"]
            isOneToOne: false
            referencedRelation: "pos_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sales_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "pos_registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sales_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "pos_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sales_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "pos_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_sessions: {
        Row: {
          cash_variance_cents: number | null
          cashier_id: string | null
          cashier_name: string | null
          closed_at: string | null
          closing_cash_cents: number | null
          expected_cash_cents: number | null
          id: string
          metadata: Json
          notes: string | null
          opened_at: string
          opening_cash_cents: number
          register_id: string
          sales_count: number
          status: string
          total_sales_cents: number
        }
        Insert: {
          cash_variance_cents?: number | null
          cashier_id?: string | null
          cashier_name?: string | null
          closed_at?: string | null
          closing_cash_cents?: number | null
          expected_cash_cents?: number | null
          id?: string
          metadata?: Json
          notes?: string | null
          opened_at?: string
          opening_cash_cents?: number
          register_id: string
          sales_count?: number
          status?: string
          total_sales_cents?: number
        }
        Update: {
          cash_variance_cents?: number | null
          cashier_id?: string | null
          cashier_name?: string | null
          closed_at?: string | null
          closing_cash_cents?: number | null
          expected_cash_cents?: number | null
          id?: string
          metadata?: Json
          notes?: string | null
          opened_at?: string
          opening_cash_cents?: number
          register_id?: string
          sales_count?: number
          status?: string
          total_sales_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "pos_sessions_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "pos_registers"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_tables: {
        Row: {
          active: boolean
          area: string | null
          created_at: string
          current_sale_id: string | null
          id: string
          name: string
          register_id: string | null
          seats: number
          status: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          area?: string | null
          created_at?: string
          current_sale_id?: string | null
          id?: string
          name: string
          register_id?: string | null
          seats?: number
          status?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          area?: string | null
          created_at?: string
          current_sale_id?: string | null
          id?: string
          name?: string
          register_id?: string | null
          seats?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_tables_current_sale_id_fkey"
            columns: ["current_sale_id"]
            isOneToOne: false
            referencedRelation: "pos_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_tables_register_id_fkey"
            columns: ["register_id"]
            isOneToOne: false
            referencedRelation: "pos_registers"
            referencedColumns: ["id"]
          },
        ]
      }
      postal_code_rules: {
        Row: {
          country: string
          example: string | null
          pattern: string
        }
        Insert: {
          country: string
          example?: string | null
          pattern: string
        }
        Update: {
          country?: string
          example?: string | null
          pattern?: string
        }
        Relationships: []
      }
      pricelist_items: {
        Row: {
          created_at: string
          days_of_week: number[] | null
          discount_pct: number | null
          fixed_price_cents: number | null
          formula_base: string | null
          id: string
          margin_pct: number | null
          min_quantity: number
          notes: string | null
          pricelist_id: string
          product_id: string | null
          rounding_cents: number | null
          surcharge_cents: number | null
          time_end: string | null
          time_start: string | null
        }
        Insert: {
          created_at?: string
          days_of_week?: number[] | null
          discount_pct?: number | null
          fixed_price_cents?: number | null
          formula_base?: string | null
          id?: string
          margin_pct?: number | null
          min_quantity?: number
          notes?: string | null
          pricelist_id: string
          product_id?: string | null
          rounding_cents?: number | null
          surcharge_cents?: number | null
          time_end?: string | null
          time_start?: string | null
        }
        Update: {
          created_at?: string
          days_of_week?: number[] | null
          discount_pct?: number | null
          fixed_price_cents?: number | null
          formula_base?: string | null
          id?: string
          margin_pct?: number | null
          min_quantity?: number
          notes?: string | null
          pricelist_id?: string
          product_id?: string | null
          rounding_cents?: number | null
          surcharge_cents?: number | null
          time_end?: string | null
          time_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pricelist_items_pricelist_id_fkey"
            columns: ["pricelist_id"]
            isOneToOne: false
            referencedRelation: "pricelists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricelist_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      pricelist_revisions: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          id: string
          item_id: string | null
          pricelist_id: string | null
          snapshot: Json
          table_name: string
        }
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          id?: string
          item_id?: string | null
          pricelist_id?: string | null
          snapshot: Json
          table_name: string
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          id?: string
          item_id?: string | null
          pricelist_id?: string | null
          snapshot?: Json
          table_name?: string
        }
        Relationships: []
      }
      pricelists: {
        Row: {
          company_id: string | null
          country: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          id: string
          is_active: boolean
          is_default: boolean
          lead_id: string | null
          name: string
          priority: number
          segment: string | null
          updated_at: string
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          company_id?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          lead_id?: string | null
          name: string
          priority?: number
          segment?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          company_id?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          lead_id?: string | null
          name?: string
          priority?: number
          segment?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pricelists_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricelists_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_suggestions: {
        Row: {
          created_at: string
          id: string
          location_id: string
          materialized_ref_id: string | null
          materialized_ref_type: string | null
          needed_by: string | null
          preferred_vendor_id: string | null
          procurement_method: string
          product_id: string
          reasoning: Json | null
          resolved_at: string | null
          resolved_by: string | null
          source: string
          status: string
          suggested_qty: number
        }
        Insert: {
          created_at?: string
          id?: string
          location_id: string
          materialized_ref_id?: string | null
          materialized_ref_type?: string | null
          needed_by?: string | null
          preferred_vendor_id?: string | null
          procurement_method: string
          product_id: string
          reasoning?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          source?: string
          status?: string
          suggested_qty: number
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string
          materialized_ref_id?: string | null
          materialized_ref_type?: string | null
          needed_by?: string | null
          preferred_vendor_id?: string | null
          procurement_method?: string
          product_id?: string
          reasoning?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          source?: string
          status?: string
          suggested_qty?: number
        }
        Relationships: [
          {
            foreignKeyName: "procurement_suggestions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_suggestions_preferred_vendor_id_fkey"
            columns: ["preferred_vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "procurement_suggestions_preferred_vendor_id_fkey"
            columns: ["preferred_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_suggestions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_attribute_values: {
        Row: {
          attribute_id: string
          created_at: string
          id: string
          sort_order: number
          value: string
        }
        Insert: {
          attribute_id: string
          created_at?: string
          id?: string
          sort_order?: number
          value: string
        }
        Update: {
          attribute_id?: string
          created_at?: string
          id?: string
          sort_order?: number
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_attribute_values_attribute_id_fkey"
            columns: ["attribute_id"]
            isOneToOne: false
            referencedRelation: "product_attributes"
            referencedColumns: ["id"]
          },
        ]
      }
      product_attributes: {
        Row: {
          created_at: string
          display_type: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_type?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_type?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          costing_method: string
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          slug: string
          sort_order: number | null
          updated_at: string
        }
        Insert: {
          costing_method?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          slug: string
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          costing_method?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          slug?: string
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      product_stock: {
        Row: {
          auto_reorder: boolean
          created_at: string
          id: string
          last_counted_at: string | null
          product_id: string
          quantity_on_hand: number
          quantity_reserved: number
          reorder_point: number
          reorder_quantity: number | null
          updated_at: string
        }
        Insert: {
          auto_reorder?: boolean
          created_at?: string
          id?: string
          last_counted_at?: string | null
          product_id: string
          quantity_on_hand?: number
          quantity_reserved?: number
          reorder_point?: number
          reorder_quantity?: number | null
          updated_at?: string
        }
        Update: {
          auto_reorder?: boolean
          created_at?: string
          id?: string
          last_counted_at?: string | null
          product_id?: string
          quantity_on_hand?: number
          quantity_reserved?: number
          reorder_point?: number
          reorder_quantity?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_stock_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variant_values: {
        Row: {
          attribute_value_id: string
          variant_id: string
        }
        Insert: {
          attribute_value_id: string
          variant_id: string
        }
        Update: {
          attribute_value_id?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variant_values_attribute_value_id_fkey"
            columns: ["attribute_value_id"]
            isOneToOne: false
            referencedRelation: "product_attribute_values"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variant_values_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          barcode: string | null
          created_at: string
          id: string
          image_url: string | null
          is_active: boolean
          price_delta_cents: number
          product_id: string
          sku: string | null
          stock_quantity: number | null
          updated_at: string
        }
        Insert: {
          barcode?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          price_delta_cents?: number
          product_id: string
          sku?: string | null
          stock_quantity?: number | null
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          price_delta_cents?: number
          product_id?: string
          sku?: string | null
          stock_quantity?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          allow_backorder: boolean
          available_in_pos: boolean
          barcode: string | null
          billing_interval: string | null
          category_id: string | null
          cost_cents: number | null
          created_at: string
          currency: string
          default_term_months: number | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          low_stock_threshold: number
          name: string
          pos_category_id: string | null
          price_cents: number
          sales_uom_id: string | null
          sort_order: number | null
          stock_quantity: number | null
          stripe_price_id: string | null
          track_inventory: boolean
          type: Database["public"]["Enums"]["product_type"]
          updated_at: string
          weight_grams: number | null
        }
        Insert: {
          allow_backorder?: boolean
          available_in_pos?: boolean
          barcode?: string | null
          billing_interval?: string | null
          category_id?: string | null
          cost_cents?: number | null
          created_at?: string
          currency?: string
          default_term_months?: number | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          low_stock_threshold?: number
          name: string
          pos_category_id?: string | null
          price_cents?: number
          sales_uom_id?: string | null
          sort_order?: number | null
          stock_quantity?: number | null
          stripe_price_id?: string | null
          track_inventory?: boolean
          type?: Database["public"]["Enums"]["product_type"]
          updated_at?: string
          weight_grams?: number | null
        }
        Update: {
          allow_backorder?: boolean
          available_in_pos?: boolean
          barcode?: string | null
          billing_interval?: string | null
          category_id?: string | null
          cost_cents?: number | null
          created_at?: string
          currency?: string
          default_term_months?: number | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          low_stock_threshold?: number
          name?: string
          pos_category_id?: string | null
          price_cents?: number
          sales_uom_id?: string | null
          sort_order?: number | null
          stock_quantity?: number | null
          stripe_price_id?: string | null
          track_inventory?: boolean
          type?: Database["public"]["Enums"]["product_type"]
          updated_at?: string
          weight_grams?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_pos_category_id_fkey"
            columns: ["pos_category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_sales_uom_id_fkey"
            columns: ["sales_uom_id"]
            isOneToOne: false
            referencedRelation: "uoms"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          email: string
          email_from_address: string | null
          email_from_name: string | null
          email_reply_to: string | null
          full_name: string | null
          id: string
          preferences: Json
          show_as_author: boolean | null
          title: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          email: string
          email_from_address?: string | null
          email_from_name?: string | null
          email_reply_to?: string | null
          full_name?: string | null
          id: string
          preferences?: Json
          show_as_author?: boolean | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          email?: string
          email_from_address?: string | null
          email_from_name?: string | null
          email_reply_to?: string | null
          full_name?: string | null
          id?: string
          preferences?: Json
          show_as_author?: boolean | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      project_members: {
        Row: {
          created_at: string
          hourly_rate_override_cents: number | null
          id: string
          project_id: string
          role: string
          tracks_time: boolean
          user_id: string
        }
        Insert: {
          created_at?: string
          hourly_rate_override_cents?: number | null
          id?: string
          project_id: string
          role?: string
          tracks_time?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          hourly_rate_override_cents?: number | null
          id?: string
          project_id?: string
          role?: string
          tracks_time?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          is_reached: boolean
          name: string
          project_id: string
          reached_at: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          is_reached?: boolean
          name: string
          project_id: string
          reached_at?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          is_reached?: boolean
          name?: string
          project_id?: string
          reached_at?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_task_dependencies: {
        Row: {
          created_at: string
          depends_on_task_id: string
          id: string
          task_id: string
        }
        Insert: {
          created_at?: string
          depends_on_task_id: string
          id?: string
          task_id: string
        }
        Update: {
          created_at?: string
          depends_on_task_id?: string
          id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_task_dependencies_depends_on_task_id_fkey"
            columns: ["depends_on_task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_task_dependencies_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      project_tasks: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          created_by_agent: string | null
          description: string | null
          due_date: string | null
          estimated_hours: number | null
          id: string
          area: string | null
          milestone_id: string | null
          parent_task_id: string | null
          priority: Database["public"]["Enums"]["project_task_priority"]
          project_id: string
          sort_order: number
          start_date: string | null
          status: Database["public"]["Enums"]["project_task_status"]
          title: string
          updated_at: string
          updated_by: string | null
          updated_by_agent: string | null
        }
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_agent?: string | null
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          area?: string | null
          milestone_id?: string | null
          parent_task_id?: string | null
          priority?: Database["public"]["Enums"]["project_task_priority"]
          project_id: string
          sort_order?: number
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_task_status"]
          title: string
          updated_at?: string
          updated_by?: string | null
          updated_by_agent?: string | null
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          created_by_agent?: string | null
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          area?: string | null
          milestone_id?: string | null
          parent_task_id?: string | null
          priority?: Database["public"]["Enums"]["project_task_priority"]
          project_id?: string
          sort_order?: number
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_task_status"]
          title?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "project_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_parent_task_id_fkey"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_templates: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          spec: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          spec?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          spec?: Json
          updated_at?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          budget_hours: number | null
          client_name: string | null
          color: string | null
          created_at: string
          created_by: string | null
          created_by_agent: string | null
          currency: string | null
          deadline: string | null
          description: string | null
          hourly_rate_cents: number | null
          id: string
          is_active: boolean | null
          is_billable: boolean | null
          name: string
          owner_id: string | null
          partner_id: string | null
          status: string
          task_workflow: Json | null
          updated_at: string
          updated_by: string | null
          updated_by_agent: string | null
          visibility: string
        }
        Insert: {
          budget_hours?: number | null
          client_name?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          created_by_agent?: string | null
          currency?: string | null
          deadline?: string | null
          description?: string | null
          hourly_rate_cents?: number | null
          id?: string
          is_active?: boolean | null
          is_billable?: boolean | null
          name: string
          owner_id?: string | null
          partner_id?: string | null
          status?: string
          task_workflow?: Json | null
          updated_at?: string
          updated_by?: string | null
          updated_by_agent?: string | null
          visibility?: string
        }
        Update: {
          budget_hours?: number | null
          client_name?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          created_by_agent?: string | null
          currency?: string | null
          deadline?: string | null
          description?: string | null
          hourly_rate_cents?: number | null
          id?: string
          is_active?: boolean | null
          is_billable?: boolean | null
          name?: string
          owner_id?: string | null
          partner_id?: string | null
          status?: string
          task_workflow?: Json | null
          updated_at?: string
          updated_by?: string | null
          updated_by_agent?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_lines: {
        Row: {
          created_at: string
          description: string
          id: string
          product_id: string | null
          purchase_order_id: string
          quantity: number
          received_quantity: number
          tax_rate: number
          total_cents: number
          unit_price_cents: number
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          product_id?: string | null
          purchase_order_id: string
          quantity?: number
          received_quantity?: number
          tax_rate?: number
          total_cents: number
          unit_price_cents: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          product_id?: string | null
          purchase_order_id?: string
          quantity?: number
          received_quantity?: number
          tax_rate?: number
          total_cents?: number
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_revisions: {
        Row: {
          amount_delta_cents: number | null
          approval_request_id: string | null
          created_at: string
          created_by: string | null
          id: string
          new_total_cents: number | null
          prev_total_cents: number | null
          purchase_order_id: string
          reason: string | null
          revision_number: number
          snapshot: Json
        }
        Insert: {
          amount_delta_cents?: number | null
          approval_request_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          new_total_cents?: number | null
          prev_total_cents?: number | null
          purchase_order_id: string
          reason?: string | null
          revision_number: number
          snapshot: Json
        }
        Update: {
          amount_delta_cents?: number | null
          approval_request_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          new_total_cents?: number | null
          prev_total_cents?: number | null
          purchase_order_id?: string
          reason?: string | null
          revision_number?: number
          snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_revisions_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          exchange_rate: number
          expected_delivery: string | null
          id: string
          notes: string | null
          order_date: string
          partner_id: string | null
          po_number: string
          status: Database["public"]["Enums"]["purchase_order_status"]
          subtotal_cents: number
          tax_cents: number
          total_cents: number
          updated_at: string
          vendor_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          currency: string
          exchange_rate?: number
          expected_delivery?: string | null
          id?: string
          notes?: string | null
          order_date?: string
          partner_id?: string | null
          po_number: string
          status?: Database["public"]["Enums"]["purchase_order_status"]
          subtotal_cents?: number
          tax_cents?: number
          total_cents?: number
          updated_at?: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          exchange_rate?: number
          expected_delivery?: string | null
          id?: string
          notes?: string | null
          order_date?: string
          partner_id?: string | null
          po_number?: string
          status?: Database["public"]["Enums"]["purchase_order_status"]
          subtotal_cents?: number
          tax_cents?: number
          total_cents?: number
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "purchase_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_attachments: {
        Row: {
          created_at: string
          document_id: string
          filename: string
          id: string
          quote_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          document_id: string
          filename: string
          id?: string
          quote_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          document_id?: string
          filename?: string
          id?: string
          quote_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_attachments_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_attachments_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_items: {
        Row: {
          created_at: string
          description: string
          discount_pct: number
          id: string
          is_optional: boolean
          line_subtotal_cents: number
          line_tax_cents: number
          line_total_cents: number
          position: number
          product_id: string | null
          quantity: number
          quote_id: string
          selected_by_customer: boolean
          tax_rate_pct: number
          unit: string | null
          unit_price_cents: number
          updated_at: string
          variant_id: string | null
        }
        Insert: {
          created_at?: string
          description: string
          discount_pct?: number
          id?: string
          is_optional?: boolean
          line_subtotal_cents?: number
          line_tax_cents?: number
          line_total_cents?: number
          position?: number
          product_id?: string | null
          quantity?: number
          quote_id: string
          selected_by_customer?: boolean
          tax_rate_pct?: number
          unit?: string | null
          unit_price_cents?: number
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          discount_pct?: number
          id?: string
          is_optional?: boolean
          line_subtotal_cents?: number
          line_tax_cents?: number
          line_total_cents?: number
          position?: number
          product_id?: string | null
          quantity?: number
          quote_id?: string
          selected_by_customer?: boolean
          tax_rate_pct?: number
          unit?: string | null
          unit_price_cents?: number
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_items_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_revisions: {
        Row: {
          amount_delta_cents: number | null
          approval_request_id: string | null
          created_at: string
          created_by: string | null
          id: string
          new_total_cents: number | null
          prev_total_cents: number | null
          quote_id: string
          reason: string | null
          revision_number: number
          snapshot: Json
        }
        Insert: {
          amount_delta_cents?: number | null
          approval_request_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          new_total_cents?: number | null
          prev_total_cents?: number | null
          quote_id: string
          reason?: string | null
          revision_number: number
          snapshot: Json
        }
        Update: {
          amount_delta_cents?: number | null
          approval_request_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          new_total_cents?: number | null
          prev_total_cents?: number | null
          quote_id?: string
          reason?: string | null
          revision_number?: number
          snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "quote_revisions_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_signatures: {
        Row: {
          action: string
          comment: string | null
          content_hash: string | null
          created_at: string
          id: string
          ip_address: string | null
          quote_id: string
          signature_data: string | null
          signature_image: string | null
          signer_email: string | null
          signer_name: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          comment?: string | null
          content_hash?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          quote_id: string
          signature_data?: string | null
          signature_image?: string | null
          signer_email?: string | null
          signer_name?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          comment?: string | null
          content_hash?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          quote_id?: string
          signature_data?: string | null
          signature_image?: string | null
          signer_email?: string | null
          signer_name?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_signatures_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_templates: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          default_valid_days: number | null
          description: string | null
          id: string
          intro_text: string | null
          is_active: boolean
          items: Json
          name: string
          terms_text: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          currency?: string
          default_valid_days?: number | null
          description?: string | null
          id?: string
          intro_text?: string | null
          is_active?: boolean
          items?: Json
          name: string
          terms_text?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          default_valid_days?: number | null
          description?: string | null
          id?: string
          intro_text?: string | null
          is_active?: boolean
          items?: Json
          name?: string
          terms_text?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      quote_versions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          quote_id: string
          reason: string | null
          snapshot: Json
          version_number: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          quote_id: string
          reason?: string | null
          snapshot: Json
          version_number: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          quote_id?: string
          reason?: string | null
          snapshot?: Json
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_versions_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          accept_token: string | null
          accepted_at: string | null
          approval_request_id: string | null
          company_id: string | null
          converted_at: string | null
          converted_to_invoice_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          customer_address: string | null
          customer_company: string | null
          customer_email: string | null
          customer_name: string | null
          deal_id: string | null
          default_term_months: number | null
          discount_cents: number
          exchange_rate: number
          expiry_reminder_sent_at: string | null
          id: string
          intro_text: string | null
          invoice_id: string | null
          lead_id: string | null
          line_items: Json
          notes: string | null
          owner_id: string | null
          paid_at: string | null
          partner_id: string | null
          partner_invoice_id: string | null
          partner_shipping_id: string | null
          prepayment_pct: number | null
          quote_number: string
          rejected_at: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["quote_status"]
          subtotal_cents: number
          tax_cents: number
          tax_rate: number
          template_id: string | null
          terms_text: string | null
          title: string | null
          total_cents: number
          updated_at: string
          valid_until: string | null
          version: number
          viewed_at: string | null
        }
        Insert: {
          accept_token?: string | null
          accepted_at?: string | null
          approval_request_id?: string | null
          company_id?: string | null
          converted_at?: string | null
          converted_to_invoice_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_address?: string | null
          customer_company?: string | null
          customer_email?: string | null
          customer_name?: string | null
          deal_id?: string | null
          default_term_months?: number | null
          discount_cents?: number
          exchange_rate?: number
          expiry_reminder_sent_at?: string | null
          id?: string
          intro_text?: string | null
          invoice_id?: string | null
          lead_id?: string | null
          line_items?: Json
          notes?: string | null
          owner_id?: string | null
          paid_at?: string | null
          partner_id?: string | null
          partner_invoice_id?: string | null
          partner_shipping_id?: string | null
          prepayment_pct?: number | null
          quote_number: string
          rejected_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["quote_status"]
          subtotal_cents?: number
          tax_cents?: number
          tax_rate?: number
          template_id?: string | null
          terms_text?: string | null
          title?: string | null
          total_cents?: number
          updated_at?: string
          valid_until?: string | null
          version?: number
          viewed_at?: string | null
        }
        Update: {
          accept_token?: string | null
          accepted_at?: string | null
          approval_request_id?: string | null
          company_id?: string | null
          converted_at?: string | null
          converted_to_invoice_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_address?: string | null
          customer_company?: string | null
          customer_email?: string | null
          customer_name?: string | null
          deal_id?: string | null
          default_term_months?: number | null
          discount_cents?: number
          exchange_rate?: number
          expiry_reminder_sent_at?: string | null
          id?: string
          intro_text?: string | null
          invoice_id?: string | null
          lead_id?: string | null
          line_items?: Json
          notes?: string | null
          owner_id?: string | null
          paid_at?: string | null
          partner_id?: string | null
          partner_invoice_id?: string | null
          partner_shipping_id?: string | null
          prepayment_pct?: number | null
          quote_number?: string
          rejected_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["quote_status"]
          subtotal_cents?: number
          tax_cents?: number
          tax_rate?: number
          template_id?: string | null
          terms_text?: string | null
          title?: string | null
          total_cents?: number
          updated_at?: string
          valid_until?: string | null
          version?: number
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_approval_request_id_fkey"
            columns: ["approval_request_id"]
            isOneToOne: false
            referencedRelation: "approval_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_invoice_id_fkey"
            columns: ["partner_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_partner_shipping_id_fkey"
            columns: ["partner_shipping_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "quote_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      reconciliation_matches: {
        Row: {
          amount_cents: number
          bank_transaction_id: string
          confidence: number | null
          created_at: string
          created_by: string | null
          entity_id: string | null
          entity_type: string
          id: string
          match_type: string
          notes: string | null
          reconciliation_id: string | null
          variance_account_code: string | null
          variance_cents: number
          variance_journal_entry_id: string | null
        }
        Insert: {
          amount_cents: number
          bank_transaction_id: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          entity_type: string
          id?: string
          match_type?: string
          notes?: string | null
          reconciliation_id?: string | null
          variance_account_code?: string | null
          variance_cents?: number
          variance_journal_entry_id?: string | null
        }
        Update: {
          amount_cents?: number
          bank_transaction_id?: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          match_type?: string
          notes?: string | null
          reconciliation_id?: string | null
          variance_account_code?: string | null
          variance_cents?: number
          variance_journal_entry_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reconciliation_matches_bank_transaction_id_fkey"
            columns: ["bank_transaction_id"]
            isOneToOne: false
            referencedRelation: "bank_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliation_matches_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "payment_reconciliations"
            referencedColumns: ["id"]
          },
        ]
      }
      reconciliation_rules: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          match_field: string
          match_type: string
          name: string
          pattern: string
          priority: number
          suggested_account_code: string | null
          suggested_category: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          match_field: string
          match_type: string
          name: string
          pattern: string
          priority?: number
          suggested_account_code?: string | null
          suggested_category?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          match_field?: string
          match_type?: string
          name?: string
          pattern?: string
          priority?: number
          suggested_account_code?: string | null
          suggested_category?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      reconciliation_signoffs: {
        Row: {
          bank_account_id: string
          book_balance_cents: number
          created_at: string
          currency: string
          difference_cents: number
          id: string
          notes: string | null
          period_end: string
          period_start: string
          reconciled_at: string
          reconciled_by: string | null
          statement_balance_cents: number
        }
        Insert: {
          bank_account_id: string
          book_balance_cents: number
          created_at?: string
          currency?: string
          difference_cents: number
          id?: string
          notes?: string | null
          period_end: string
          period_start: string
          reconciled_at?: string
          reconciled_by?: string | null
          statement_balance_cents: number
        }
        Update: {
          bank_account_id?: string
          book_balance_cents?: number
          created_at?: string
          currency?: string
          difference_cents?: number
          id?: string
          notes?: string | null
          period_end?: string
          period_start?: string
          reconciled_at?: string
          reconciled_by?: string | null
          statement_balance_cents?: number
        }
        Relationships: []
      }
      recurring_quote_templates: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          generated_count: number
          id: string
          interval: string
          last_generated_at: string | null
          last_generated_quote_id: string | null
          name: string
          next_run_at: string
          notes: string | null
          source_quote_id: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          generated_count?: number
          id?: string
          interval: string
          last_generated_at?: string | null
          last_generated_quote_id?: string | null
          name: string
          next_run_at: string
          notes?: string | null
          source_quote_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          generated_count?: number
          id?: string
          interval?: string
          last_generated_at?: string | null
          last_generated_quote_id?: string | null
          name?: string
          next_run_at?: string
          notes?: string | null
          source_quote_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_quote_templates_source_quote_id_fkey"
            columns: ["source_quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_checks: {
        Row: {
          application_id: string
          checked_by: string | null
          completed_at: string | null
          created_at: string
          id: string
          notes: string | null
          rating: number | null
          referee_email: string | null
          referee_name: string
          referee_phone: string | null
          relationship: string | null
          status: string
          updated_at: string
        }
        Insert: {
          application_id: string
          checked_by?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          rating?: number | null
          referee_email?: string | null
          referee_name: string
          referee_phone?: string | null
          relationship?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          application_id?: string
          checked_by?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          rating?: number | null
          referee_email?: string | null
          referee_name?: string
          referee_phone?: string | null
          relationship?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reference_checks_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      reorder_rules: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          lead_time_days: number
          location_id: string
          max_qty: number
          min_qty: number
          preferred_vendor_id: string | null
          procurement_method: string
          product_id: string
          reorder_qty: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          lead_time_days?: number
          location_id: string
          max_qty?: number
          min_qty?: number
          preferred_vendor_id?: string | null
          procurement_method?: string
          product_id: string
          reorder_qty?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          lead_time_days?: number
          location_id?: string
          max_qty?: number
          min_qty?: number
          preferred_vendor_id?: string | null
          procurement_method?: string
          product_id?: string
          reorder_qty?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reorder_rules_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reorder_rules_preferred_vendor_id_fkey"
            columns: ["preferred_vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "reorder_rules_preferred_vendor_id_fkey"
            columns: ["preferred_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reorder_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      return_items: {
        Row: {
          chosen_action: string | null
          condition: string | null
          created_at: string
          id: string
          notes: string | null
          order_item_id: string | null
          product_id: string | null
          quantity: number
          restock: boolean
          restocked_at: string | null
          restocked_qty: number | null
          return_id: string
          suggested_action: string | null
          unit_refund_cents: number | null
        }
        Insert: {
          chosen_action?: string | null
          condition?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          order_item_id?: string | null
          product_id?: string | null
          quantity?: number
          restock?: boolean
          restocked_at?: string | null
          restocked_qty?: number | null
          return_id: string
          suggested_action?: string | null
          unit_refund_cents?: number | null
        }
        Update: {
          chosen_action?: string | null
          condition?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          order_item_id?: string | null
          product_id?: string | null
          quantity?: number
          restock?: boolean
          restocked_at?: string | null
          restocked_qty?: number | null
          return_id?: string
          suggested_action?: string | null
          unit_refund_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "return_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_items_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "returns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_items_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "returns_awaiting_inspection"
            referencedColumns: ["return_id"]
          },
        ]
      }
      return_pickups: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          carrier: string | null
          city: string | null
          country: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          pickup_date: string
          pickup_number: string
          pickup_window: string | null
          postal_code: string | null
          rma_id: string
          status: string
          tracking_reference: string | null
          updated_at: string
        }
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          carrier?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          pickup_date: string
          pickup_number?: string
          pickup_window?: string | null
          postal_code?: string | null
          rma_id: string
          status?: string
          tracking_reference?: string | null
          updated_at?: string
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          carrier?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          pickup_date?: string
          pickup_number?: string
          pickup_window?: string | null
          postal_code?: string | null
          rma_id?: string
          status?: string
          tracking_reference?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "return_pickups_rma_id_fkey"
            columns: ["rma_id"]
            isOneToOne: false
            referencedRelation: "returns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_pickups_rma_id_fkey"
            columns: ["rma_id"]
            isOneToOne: false
            referencedRelation: "returns_awaiting_inspection"
            referencedColumns: ["return_id"]
          },
        ]
      }
      return_to_vendor: {
        Row: {
          created_at: string
          created_by: string | null
          credit_memo_id: string | null
          credited_at: string | null
          expected_credit_cents: number
          id: string
          items: Json
          notes: string | null
          partner_id: string | null
          rma_id: string
          rtv_number: string
          sent_at: string | null
          status: string
          updated_at: string
          vendor_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          credit_memo_id?: string | null
          credited_at?: string | null
          expected_credit_cents?: number
          id?: string
          items?: Json
          notes?: string | null
          partner_id?: string | null
          rma_id: string
          rtv_number?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          credit_memo_id?: string | null
          credited_at?: string | null
          expected_credit_cents?: number
          id?: string
          items?: Json
          notes?: string | null
          partner_id?: string | null
          rma_id?: string
          rtv_number?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "return_to_vendor_credit_memo_id_fkey"
            columns: ["credit_memo_id"]
            isOneToOne: false
            referencedRelation: "vendor_credit_memos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_to_vendor_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_to_vendor_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_to_vendor_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_to_vendor_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_to_vendor_rma_id_fkey"
            columns: ["rma_id"]
            isOneToOne: false
            referencedRelation: "returns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_to_vendor_rma_id_fkey"
            columns: ["rma_id"]
            isOneToOne: false
            referencedRelation: "returns_awaiting_inspection"
            referencedColumns: ["return_id"]
          },
          {
            foreignKeyName: "return_to_vendor_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "return_to_vendor_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      returns: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          customer_notes: string | null
          id: string
          inspected_at: string | null
          inspection_notes: string | null
          internal_notes: string | null
          order_id: string
          reason: string | null
          reason_code: string | null
          received_at: string | null
          refund_amount_cents: number | null
          refund_currency: string | null
          refund_method: string | null
          refund_processed_at: string | null
          restocking_fee_cents: number
          return_carrier_code: string | null
          return_label_url: string | null
          return_tracking_number: string | null
          rma_number: string
          status: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          customer_notes?: string | null
          id?: string
          inspected_at?: string | null
          inspection_notes?: string | null
          internal_notes?: string | null
          order_id: string
          reason?: string | null
          reason_code?: string | null
          received_at?: string | null
          refund_amount_cents?: number | null
          refund_currency?: string | null
          refund_method?: string | null
          refund_processed_at?: string | null
          restocking_fee_cents?: number
          return_carrier_code?: string | null
          return_label_url?: string | null
          return_tracking_number?: string | null
          rma_number: string
          status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          customer_notes?: string | null
          id?: string
          inspected_at?: string | null
          inspection_notes?: string | null
          internal_notes?: string | null
          order_id?: string
          reason?: string | null
          reason_code?: string | null
          received_at?: string | null
          refund_amount_cents?: number | null
          refund_currency?: string | null
          refund_method?: string | null
          refund_processed_at?: string | null
          restocking_fee_cents?: number
          return_carrier_code?: string | null
          return_label_url?: string | null
          return_tracking_number?: string | null
          rma_number?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      rfq_bids: {
        Row: {
          created_at: string
          id: string
          invited_at: string
          lead_time_days: number | null
          line_offers: Json
          notes: string | null
          partner_id: string | null
          payment_terms: string | null
          rfq_id: string
          status: Database["public"]["Enums"]["rfq_bid_status"]
          submitted_at: string | null
          total_cents: number
          updated_at: string
          validity_days: number | null
          vendor_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          invited_at?: string
          lead_time_days?: number | null
          line_offers?: Json
          notes?: string | null
          partner_id?: string | null
          payment_terms?: string | null
          rfq_id: string
          status?: Database["public"]["Enums"]["rfq_bid_status"]
          submitted_at?: string | null
          total_cents?: number
          updated_at?: string
          validity_days?: number | null
          vendor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_at?: string
          lead_time_days?: number | null
          line_offers?: Json
          notes?: string | null
          partner_id?: string | null
          payment_terms?: string | null
          rfq_id?: string
          status?: Database["public"]["Enums"]["rfq_bid_status"]
          submitted_at?: string | null
          total_cents?: number
          updated_at?: string
          validity_days?: number | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rfq_bids_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfq_bids_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfq_bids_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfq_bids_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfq_bids_rfq_id_fkey"
            columns: ["rfq_id"]
            isOneToOne: false
            referencedRelation: "rfqs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfq_bids_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "rfq_bids_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      rfq_lines: {
        Row: {
          created_at: string
          description: string
          id: string
          notes: string | null
          position: number
          product_id: string | null
          quantity: number
          rfq_id: string
          target_unit_price_cents: number | null
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          notes?: string | null
          position?: number
          product_id?: string | null
          quantity?: number
          rfq_id: string
          target_unit_price_cents?: number | null
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          notes?: string | null
          position?: number
          product_id?: string | null
          quantity?: number
          rfq_id?: string
          target_unit_price_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rfq_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfq_lines_rfq_id_fkey"
            columns: ["rfq_id"]
            isOneToOne: false
            referencedRelation: "rfqs"
            referencedColumns: ["id"]
          },
        ]
      }
      rfqs: {
        Row: {
          awarded_po_id: string | null
          awarded_vendor_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          expected_delivery: string | null
          id: string
          issue_date: string
          notes: string | null
          response_deadline: string | null
          rfq_number: string
          status: Database["public"]["Enums"]["rfq_status"]
          title: string
          updated_at: string
        }
        Insert: {
          awarded_po_id?: string | null
          awarded_vendor_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          expected_delivery?: string | null
          id?: string
          issue_date?: string
          notes?: string | null
          response_deadline?: string | null
          rfq_number: string
          status?: Database["public"]["Enums"]["rfq_status"]
          title: string
          updated_at?: string
        }
        Update: {
          awarded_po_id?: string | null
          awarded_vendor_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          expected_delivery?: string | null
          id?: string
          issue_date?: string
          notes?: string | null
          response_deadline?: string | null
          rfq_number?: string
          status?: Database["public"]["Enums"]["rfq_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rfqs_awarded_po_id_fkey"
            columns: ["awarded_po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rfqs_awarded_vendor_id_fkey"
            columns: ["awarded_vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "rfqs_awarded_vendor_id_fkey"
            columns: ["awarded_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      river_posts: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          media_urls: Json
          parent_id: string | null
          pinned: boolean
          reaction_count: number
          reply_count: number
          updated_at: string
        }
        Insert: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          media_urls?: Json
          parent_id?: string | null
          pinned?: boolean
          reaction_count?: number
          reply_count?: number
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          media_urls?: Json
          parent_id?: string | null
          pinned?: boolean
          reaction_count?: number
          reply_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "river_posts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "river_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      river_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          post_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "river_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "river_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      role_module_access: {
        Row: {
          created_at: string
          id: string
          module_id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          module_id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          module_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      role_module_access_defaults: {
        Row: {
          module_id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          module_id: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          module_id?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      routing_operations: {
        Row: {
          bom_id: string
          created_at: string
          duration_minutes: number
          id: string
          name: string
          sequence: number
          work_center_id: string
        }
        Insert: {
          bom_id: string
          created_at?: string
          duration_minutes?: number
          id?: string
          name: string
          sequence?: number
          work_center_id: string
        }
        Update: {
          bom_id?: string
          created_at?: string
          duration_minutes?: number
          id?: string
          name?: string
          sequence?: number
          work_center_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routing_operations_bom_id_fkey"
            columns: ["bom_id"]
            isOneToOne: false
            referencedRelation: "bom_headers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routing_operations_work_center_id_fkey"
            columns: ["work_center_id"]
            isOneToOne: false
            referencedRelation: "work_centers"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_advances: {
        Row: {
          amount_cents: number
          created_at: string
          created_by: string | null
          employee_id: string
          granted_date: string
          id: string
          journal_id: string | null
          reason: string | null
          repaid_at: string | null
          repayment_run_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          granted_date?: string
          id?: string
          journal_id?: string | null
          reason?: string | null
          repaid_at?: string | null
          repayment_run_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          granted_date?: string
          id?: string
          journal_id?: string | null
          reason?: string | null
          repaid_at?: string | null
          repayment_run_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_advances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_grades: {
        Row: {
          code: string
          created_at: string
          currency: string
          id: string
          is_active: boolean
          level: number
          max_cents: number
          mid_cents: number | null
          min_cents: number
          name: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          level?: number
          max_cents: number
          mid_cents?: number | null
          min_cents: number
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          level?: number
          max_cents?: number
          mid_cents?: number | null
          min_cents?: number
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      salary_structure_components: {
        Row: {
          amount_cents: number
          component_type: string
          created_at: string
          id: string
          label: string
          pct_of_base: number | null
          sort_order: number
          structure_id: string
          taxable: boolean
        }
        Insert: {
          amount_cents?: number
          component_type?: string
          created_at?: string
          id?: string
          label: string
          pct_of_base?: number | null
          sort_order?: number
          structure_id: string
          taxable?: boolean
        }
        Update: {
          amount_cents?: number
          component_type?: string
          created_at?: string
          id?: string
          label?: string
          pct_of_base?: number | null
          sort_order?: number
          structure_id?: string
          taxable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "salary_structure_components_structure_id_fkey"
            columns: ["structure_id"]
            isOneToOne: false
            referencedRelation: "salary_structures"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_structures: {
        Row: {
          active: boolean
          base_salary_cents: number | null
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          base_salary_cents?: number | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          base_salary_cents?: number | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      sales_intelligence_profiles: {
        Row: {
          created_at: string
          data: Json
          id: string
          type: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          data?: Json
          id?: string
          type?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          type?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      saved_views: {
        Row: {
          config: Json
          created_at: string
          id: string
          is_default: boolean
          is_shared: boolean
          name: string
          scope: string
          updated_at: string
          user_id: string
        }
        Insert: {
          config?: Json
          created_at?: string
          id?: string
          is_default?: boolean
          is_shared?: boolean
          name: string
          scope: string
          updated_at?: string
          user_id: string
        }
        Update: {
          config?: Json
          created_at?: string
          id?: string
          is_default?: boolean
          is_shared?: boolean
          name?: string
          scope?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      service_credits: {
        Row: {
          amount_cents: number
          applied_at: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          customer_email: string | null
          id: string
          notes: string | null
          reason: string | null
          status: string
          violation_id: string | null
        }
        Insert: {
          amount_cents: number
          applied_at?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_email?: string | null
          id?: string
          notes?: string | null
          reason?: string | null
          status?: string
          violation_id?: string | null
        }
        Update: {
          amount_cents?: number
          applied_at?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_email?: string | null
          id?: string
          notes?: string | null
          reason?: string | null
          status?: string
          violation_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_credits_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_credits_violation_id_fkey"
            columns: ["violation_id"]
            isOneToOne: false
            referencedRelation: "sla_violations"
            referencedColumns: ["id"]
          },
        ]
      }
      service_order_lines: {
        Row: {
          created_at: string
          description: string
          id: string
          kind: string
          position: number | null
          product_id: string | null
          quantity: number
          service_order_id: string
          total: number | null
          unit_price: number
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          kind?: string
          position?: number | null
          product_id?: string | null
          quantity?: number
          service_order_id: string
          total?: number | null
          unit_price?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          kind?: string
          position?: number | null
          product_id?: string | null
          quantity?: number
          service_order_id?: string
          total?: number | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_order_lines_service_order_id_fkey"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      service_orders: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          contract_id: string | null
          created_at: string
          created_by: string | null
          currency: string | null
          customer_email: string | null
          customer_name: string
          customer_phone: string | null
          deal_id: string | null
          description: string | null
          first_response_at: string | null
          id: string
          invoice_id: string | null
          metadata: Json | null
          next_occurrence_at: string | null
          notes: string | null
          order_number: string | null
          parent_order_id: string | null
          partner_id: string | null
          priority: string
          project_id: string | null
          recurrence_rule: string | null
          recurrence_until: string | null
          requested_date: string | null
          scheduled_end: string | null
          scheduled_start: string | null
          service_address: string | null
          sla_resolution_due: string | null
          sla_response_due: string | null
          status: string
          title: string
          total_amount: number | null
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          customer_email?: string | null
          customer_name: string
          customer_phone?: string | null
          deal_id?: string | null
          description?: string | null
          first_response_at?: string | null
          id?: string
          invoice_id?: string | null
          metadata?: Json | null
          next_occurrence_at?: string | null
          notes?: string | null
          order_number?: string | null
          parent_order_id?: string | null
          partner_id?: string | null
          priority?: string
          project_id?: string | null
          recurrence_rule?: string | null
          recurrence_until?: string | null
          requested_date?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          service_address?: string | null
          sla_resolution_due?: string | null
          sla_response_due?: string | null
          status?: string
          title: string
          total_amount?: number | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string | null
          deal_id?: string | null
          description?: string | null
          first_response_at?: string | null
          id?: string
          invoice_id?: string | null
          metadata?: Json | null
          next_occurrence_at?: string | null
          notes?: string | null
          order_number?: string | null
          parent_order_id?: string | null
          partner_id?: string | null
          priority?: string
          project_id?: string | null
          recurrence_rule?: string | null
          recurrence_until?: string | null
          requested_date?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          service_address?: string | null
          sla_resolution_due?: string | null
          sla_response_due?: string | null
          status?: string
          title?: string
          total_amount?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_orders_parent_order_id_fkey"
            columns: ["parent_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      service_packages: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          default_priority: string
          description: string | null
          id: string
          lines: Json
          name: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          default_priority?: string
          description?: string | null
          id?: string
          lines?: Json
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          default_priority?: string
          description?: string | null
          id?: string
          lines?: Json
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      service_visits: {
        Row: {
          actual_end: string | null
          actual_start: string | null
          calendar_event_id: string | null
          created_at: string
          id: string
          proof_photos: Json
          scheduled_end: string
          scheduled_start: string
          service_order_id: string
          signature_url: string | null
          signed_at: string | null
          signed_by: string | null
          status: string
          technician_id: string | null
          technician_notes: string | null
          updated_at: string
        }
        Insert: {
          actual_end?: string | null
          actual_start?: string | null
          calendar_event_id?: string | null
          created_at?: string
          id?: string
          proof_photos?: Json
          scheduled_end: string
          scheduled_start: string
          service_order_id: string
          signature_url?: string | null
          signed_at?: string | null
          signed_by?: string | null
          status?: string
          technician_id?: string | null
          technician_notes?: string | null
          updated_at?: string
        }
        Update: {
          actual_end?: string | null
          actual_start?: string | null
          calendar_event_id?: string | null
          created_at?: string
          id?: string
          proof_photos?: Json
          scheduled_end?: string
          scheduled_start?: string
          service_order_id?: string
          signature_url?: string | null
          signed_at?: string | null
          signed_by?: string | null
          status?: string
          technician_id?: string | null
          technician_notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_visits_service_order_id_fkey"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shifts: {
        Row: {
          break_minutes: number
          created_at: string
          created_by: string | null
          employee_id: string | null
          end_time: string
          id: string
          location: string | null
          notes: string | null
          role: string | null
          shift_date: string
          start_time: string
          status: string
          updated_at: string
        }
        Insert: {
          break_minutes?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          end_time: string
          id?: string
          location?: string | null
          notes?: string | null
          role?: string | null
          shift_date: string
          start_time: string
          status?: string
          updated_at?: string
        }
        Update: {
          break_minutes?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          end_time?: string
          id?: string
          location?: string | null
          notes?: string | null
          role?: string | null
          shift_date?: string
          start_time?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shifts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      shipments: {
        Row: {
          carrier_code: string | null
          carrier_id: string | null
          contents_type: string | null
          cost_cents: number | null
          created_at: string
          customs_currency: string | null
          customs_declaration: Json | null
          customs_declared_at: string | null
          customs_items: Json
          customs_value_cents: number | null
          delivered_at: string | null
          destination_country: string | null
          id: string
          incoterm: string | null
          kind: string
          label_url: string | null
          metadata: Json | null
          order_id: string
          pickup_id: string | null
          pod_notes: string | null
          pod_photo_urls: Json
          pod_signature_url: string | null
          pod_signed_at: string | null
          pod_signed_by: string | null
          return_of_shipment_id: string | null
          shipped_at: string | null
          status: string
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
          weight_grams: number | null
        }
        Insert: {
          carrier_code?: string | null
          carrier_id?: string | null
          contents_type?: string | null
          cost_cents?: number | null
          created_at?: string
          customs_currency?: string | null
          customs_declaration?: Json | null
          customs_declared_at?: string | null
          customs_items?: Json
          customs_value_cents?: number | null
          delivered_at?: string | null
          destination_country?: string | null
          id?: string
          incoterm?: string | null
          kind?: string
          label_url?: string | null
          metadata?: Json | null
          order_id: string
          pickup_id?: string | null
          pod_notes?: string | null
          pod_photo_urls?: Json
          pod_signature_url?: string | null
          pod_signed_at?: string | null
          pod_signed_by?: string | null
          return_of_shipment_id?: string | null
          shipped_at?: string | null
          status?: string
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          weight_grams?: number | null
        }
        Update: {
          carrier_code?: string | null
          carrier_id?: string | null
          contents_type?: string | null
          cost_cents?: number | null
          created_at?: string
          customs_currency?: string | null
          customs_declaration?: Json | null
          customs_declared_at?: string | null
          customs_items?: Json
          customs_value_cents?: number | null
          delivered_at?: string | null
          destination_country?: string | null
          id?: string
          incoterm?: string | null
          kind?: string
          label_url?: string | null
          metadata?: Json | null
          order_id?: string
          pickup_id?: string | null
          pod_notes?: string | null
          pod_photo_urls?: Json
          pod_signature_url?: string | null
          pod_signed_at?: string | null
          pod_signed_by?: string | null
          return_of_shipment_id?: string | null
          shipped_at?: string | null
          status?: string
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          weight_grams?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "shipments_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_pickup_id_fkey"
            columns: ["pickup_id"]
            isOneToOne: false
            referencedRelation: "shipping_pickups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_return_of_shipment_id_fkey"
            columns: ["return_of_shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_pickups: {
        Row: {
          address: string | null
          carrier_id: string
          confirmation_ref: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          id: string
          instructions: string | null
          pickup_date: string
          status: string
          updated_at: string
          window_end: string | null
          window_start: string | null
        }
        Insert: {
          address?: string | null
          carrier_id: string
          confirmation_ref?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          instructions?: string | null
          pickup_date: string
          status?: string
          updated_at?: string
          window_end?: string | null
          window_start?: string | null
        }
        Update: {
          address?: string | null
          carrier_id?: string
          confirmation_ref?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          instructions?: string | null
          pickup_date?: string
          status?: string
          updated_at?: string
          window_end?: string | null
          window_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shipping_pickups_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_rates: {
        Row: {
          carrier_id: string
          countries: string[] | null
          created_at: string
          currency: string
          dim_divisor: number | null
          id: string
          is_active: boolean
          max_weight_grams: number | null
          min_weight_grams: number
          name: string
          price_cents: number
          updated_at: string
        }
        Insert: {
          carrier_id: string
          countries?: string[] | null
          created_at?: string
          currency?: string
          dim_divisor?: number | null
          id?: string
          is_active?: boolean
          max_weight_grams?: number | null
          min_weight_grams?: number
          name: string
          price_cents: number
          updated_at?: string
        }
        Update: {
          carrier_id?: string
          countries?: string[] | null
          created_at?: string
          currency?: string
          dim_divisor?: number | null
          id?: string
          is_active?: boolean
          max_weight_grams?: number | null
          min_weight_grams?: number
          name?: string
          price_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_rates_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          created_at: string
          id: string
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          created_at?: string
          id?: string
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      site_templates: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          icon: string
          id: string
          is_active: boolean
          name: string
          tagline: string | null
          template_json: Json
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string
          id?: string
          is_active?: boolean
          name: string
          tagline?: string | null
          template_json: Json
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string
          id?: string
          is_active?: boolean
          name?: string
          tagline?: string | null
          template_json?: Json
          updated_at?: string
        }
        Relationships: []
      }
      skills_catalog: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      sla_clock_pauses: {
        Row: {
          created_at: string
          created_by: string | null
          entity_id: string
          entity_type: string
          id: string
          paused_at: string
          reason: string | null
          resumed_at: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          entity_id: string
          entity_type: string
          id?: string
          paused_at?: string
          reason?: string | null
          resumed_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          paused_at?: string
          reason?: string | null
          resumed_at?: string | null
        }
        Relationships: []
      }
      sla_policies: {
        Row: {
          created_at: string
          description: string | null
          enabled: boolean
          entity_type: string
          escalation_actions: Json
          id: string
          metric: string
          name: string
          priority: string | null
          threshold_minutes: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          entity_type: string
          escalation_actions?: Json
          id?: string
          metric: string
          name: string
          priority?: string | null
          threshold_minutes: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          entity_type?: string
          escalation_actions?: Json
          id?: string
          metric?: string
          name?: string
          priority?: string | null
          threshold_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      sla_tier_assignments: {
        Row: {
          company_id: string | null
          created_at: string
          customer_email: string | null
          id: string
          tier_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          customer_email?: string | null
          id?: string
          tier_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          customer_email?: string | null
          id?: string
          tier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sla_tier_assignments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_tier_assignments_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "sla_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_tiers: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          threshold_multiplier: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          threshold_multiplier?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          threshold_multiplier?: number
        }
        Relationships: []
      }
      sla_violations: {
        Row: {
          actual_minutes: number
          created_at: string
          entity_id: string
          entity_priority: string | null
          entity_type: string
          escalated_at: string | null
          escalation_log: Json
          id: string
          metric: string
          notes: string | null
          policy_id: string
          remediation_note: string | null
          remediation_status: string | null
          remediation_task_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          threshold_minutes: number
        }
        Insert: {
          actual_minutes: number
          created_at?: string
          entity_id: string
          entity_priority?: string | null
          entity_type: string
          escalated_at?: string | null
          escalation_log?: Json
          id?: string
          metric: string
          notes?: string | null
          policy_id: string
          remediation_note?: string | null
          remediation_status?: string | null
          remediation_task_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          threshold_minutes: number
        }
        Update: {
          actual_minutes?: number
          created_at?: string
          entity_id?: string
          entity_priority?: string | null
          entity_type?: string
          escalated_at?: string | null
          escalation_log?: Json
          id?: string
          metric?: string
          notes?: string | null
          policy_id?: string
          remediation_note?: string | null
          remediation_status?: string | null
          remediation_task_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          threshold_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "sla_violations_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "sla_policies"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          blog_post_id: string | null
          campaign_id: string | null
          channel: string
          content: string
          created_at: string
          created_by: string | null
          error: string | null
          external_ref: string | null
          external_url: string | null
          id: string
          link_url: string | null
          media_url: string | null
          posted_at: string | null
          scheduled_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          blog_post_id?: string | null
          campaign_id?: string | null
          channel: string
          content: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          external_ref?: string | null
          external_url?: string | null
          id?: string
          link_url?: string | null
          media_url?: string | null
          posted_at?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          blog_post_id?: string | null
          campaign_id?: string | null
          channel?: string
          content?: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          external_ref?: string | null
          external_url?: string | null
          id?: string
          link_url?: string | null
          media_url?: string | null
          posted_at?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_blog_post_id_fkey"
            columns: ["blog_post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "content_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_locations: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          location_type: string
          name: string
          notes: string | null
          parent_id: string | null
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          location_type?: string
          name: string
          notes?: string | null
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          location_type?: string
          name?: string
          notes?: string | null
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_locations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_lots: {
        Row: {
          created_at: string
          expiry_date: string | null
          id: string
          lot_number: string
          lot_type: string
          manufactured_at: string | null
          notes: string | null
          product_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          expiry_date?: string | null
          id?: string
          lot_number: string
          lot_type?: string
          manufactured_at?: string | null
          notes?: string | null
          product_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          expiry_date?: string | null
          id?: string
          lot_number?: string
          lot_type?: string
          manufactured_at?: string | null
          notes?: string | null
          product_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_lots_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_moves: {
        Row: {
          created_at: string
          created_by: string | null
          from_location_id: string | null
          id: string
          lot_id: string | null
          mo_id: string | null
          move_type: string
          notes: string | null
          product_id: string
          quantity: number
          reference_id: string | null
          reference_type: string | null
          state: string
          to_location_id: string | null
          unit_cost_cents: number | null
          value_cents: number | null
          variant_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          from_location_id?: string | null
          id?: string
          lot_id?: string | null
          mo_id?: string | null
          move_type?: string
          notes?: string | null
          product_id: string
          quantity: number
          reference_id?: string | null
          reference_type?: string | null
          state?: string
          to_location_id?: string | null
          unit_cost_cents?: number | null
          value_cents?: number | null
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          from_location_id?: string | null
          id?: string
          lot_id?: string | null
          mo_id?: string | null
          move_type?: string
          notes?: string | null
          product_id?: string
          quantity?: number
          reference_id?: string | null
          reference_type?: string | null
          state?: string
          to_location_id?: string | null
          unit_cost_cents?: number | null
          value_cents?: number | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_moves_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_moves_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "stock_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_moves_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_lots"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "stock_moves_mo_id_fkey"
            columns: ["mo_id"]
            isOneToOne: false
            referencedRelation: "manufacturing_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_moves_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_moves_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_moves_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_quants: {
        Row: {
          id: string
          location_id: string
          lot_id: string | null
          product_id: string
          quantity: number
          reserved_quantity: number
          updated_at: string
        }
        Insert: {
          id?: string
          location_id: string
          lot_id?: string | null
          product_id: string
          quantity?: number
          reserved_quantity?: number
          updated_at?: string
        }
        Update: {
          id?: string
          location_id?: string
          lot_id?: string | null
          product_id?: string
          quantity?: number
          reserved_quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_quants_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_quants_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "stock_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_quants_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_lots"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "stock_quants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_reservations: {
        Row: {
          cancelled_at: string | null
          consumed_at: string | null
          id: string
          location_id: string
          lot_id: string | null
          notes: string | null
          product_id: string
          quantity: number
          reference_id: string | null
          reference_type: string | null
          reserved_at: string
          reserved_by: string | null
          state: string
        }
        Insert: {
          cancelled_at?: string | null
          consumed_at?: string | null
          id?: string
          location_id: string
          lot_id?: string | null
          notes?: string | null
          product_id: string
          quantity: number
          reference_id?: string | null
          reference_type?: string | null
          reserved_at?: string
          reserved_by?: string | null
          state?: string
        }
        Update: {
          cancelled_at?: string | null
          consumed_at?: string | null
          id?: string
          location_id?: string
          lot_id?: string | null
          notes?: string | null
          product_id?: string
          quantity?: number
          reference_id?: string | null
          reference_type?: string | null
          reserved_at?: string
          reserved_by?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_reservations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "stock_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_expiring_lots"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "stock_reservations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_valuation_layers: {
        Row: {
          created_at: string
          id: string
          move_id: string | null
          product_id: string
          quantity: number
          remaining_qty: number
          unit_cost_cents: number
          value_cents: number
          variant_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          move_id?: string | null
          product_id: string
          quantity: number
          remaining_qty: number
          unit_cost_cents: number
          value_cents: number
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          move_id?: string | null
          product_id?: string
          quantity?: number
          remaining_qty?: number
          unit_cost_cents?: number
          value_cents?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "svl_move_fkey"
            columns: ["move_id"]
            isOneToOne: false
            referencedRelation: "stock_moves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "svl_product_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_churn_reasons: {
        Row: {
          created_at: string
          customer_email: string | null
          feedback: string | null
          id: string
          metadata: Json | null
          nps_score: number | null
          reason: Database["public"]["Enums"]["churn_reason_category"]
          subscription_id: string | null
          would_return: boolean | null
        }
        Insert: {
          created_at?: string
          customer_email?: string | null
          feedback?: string | null
          id?: string
          metadata?: Json | null
          nps_score?: number | null
          reason?: Database["public"]["Enums"]["churn_reason_category"]
          subscription_id?: string | null
          would_return?: boolean | null
        }
        Update: {
          created_at?: string
          customer_email?: string | null
          feedback?: string | null
          id?: string
          metadata?: Json | null
          nps_score?: number | null
          reason?: Database["public"]["Enums"]["churn_reason_category"]
          subscription_id?: string | null
          would_return?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_churn_reasons_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_events: {
        Row: {
          created_at: string
          data: Json
          event_type: string
          id: string
          provider: string
          provider_event_id: string | null
          subscription_id: string | null
        }
        Insert: {
          created_at?: string
          data?: Json
          event_type: string
          id?: string
          provider?: string
          provider_event_id?: string | null
          subscription_id?: string | null
        }
        Update: {
          created_at?: string
          data?: Json
          event_type?: string
          id?: string
          provider?: string
          provider_event_id?: string | null
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_events_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          billing_interval: string
          billing_interval_count: number
          commitment_months: number
          created_at: string
          currency: string
          description: string | null
          features: Json
          id: string
          is_active: boolean
          name: string
          product_id: string | null
          product_name: string
          trial_days: number
          unit_amount_cents: number
          updated_at: string
        }
        Insert: {
          billing_interval?: string
          billing_interval_count?: number
          commitment_months?: number
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          id?: string
          is_active?: boolean
          name: string
          product_id?: string | null
          product_name: string
          trial_days?: number
          unit_amount_cents: number
          updated_at?: string
        }
        Update: {
          billing_interval?: string
          billing_interval_count?: number
          commitment_months?: number
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          id?: string
          is_active?: boolean
          name?: string
          product_id?: string | null
          product_name?: string
          trial_days?: number
          unit_amount_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_plans_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_winback_campaigns: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          cta_url: string | null
          description: string | null
          discount_duration_months: number | null
          discount_percent: number | null
          email_body: string | null
          email_subject: string | null
          id: string
          name: string
          offer_type: string
          target_segment: Json | null
          trigger_type: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          cta_url?: string | null
          description?: string | null
          discount_duration_months?: number | null
          discount_percent?: number | null
          email_body?: string | null
          email_subject?: string | null
          id?: string
          name: string
          offer_type?: string
          target_segment?: Json | null
          trigger_type?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          cta_url?: string | null
          description?: string | null
          discount_duration_months?: number | null
          discount_percent?: number | null
          email_body?: string | null
          email_subject?: string | null
          id?: string
          name?: string
          offer_type?: string
          target_segment?: Json | null
          trigger_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscription_winback_sends: {
        Row: {
          campaign_id: string | null
          channel: string
          converted_at: string | null
          created_at: string
          customer_email: string
          id: string
          metadata: Json | null
          opened_at: string | null
          sent_at: string | null
          status: string
          subscription_id: string | null
        }
        Insert: {
          campaign_id?: string | null
          channel?: string
          converted_at?: string | null
          created_at?: string
          customer_email: string
          id?: string
          metadata?: Json | null
          opened_at?: string | null
          sent_at?: string | null
          status?: string
          subscription_id?: string | null
        }
        Update: {
          campaign_id?: string | null
          channel?: string
          converted_at?: string | null
          created_at?: string
          customer_email?: string
          id?: string
          metadata?: Json | null
          opened_at?: string | null
          sent_at?: string | null
          status?: string
          subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_winback_sends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "subscription_winback_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_winback_sends_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          at_risk: boolean
          at_risk_reason: string | null
          auto_finalize: boolean
          billing_contact_email: string | null
          billing_interval: string | null
          billing_interval_count: number
          cancel_at: string | null
          cancel_at_period_end: boolean
          canceled_at: string | null
          commitment_end: string | null
          commitment_months: number | null
          commitment_start: string | null
          contract_id: string | null
          contract_line: number
          created_at: string
          currency: string
          current_period_end: string | null
          current_period_start: string | null
          customer_email: string | null
          customer_name: string | null
          ended_at: string | null
          health_score: number | null
          id: string
          last_invoice_id: string | null
          metadata: Json
          next_invoice_date: string | null
          partner_id: string | null
          payment_terms: string
          plan_id: string | null
          po_number: string | null
          product_id: string | null
          product_name: string | null
          provider: string
          provider_customer_id: string | null
          provider_price_id: string | null
          provider_subscription_id: string | null
          quantity: number
          renewal_reminder_sent_at: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          trial_end: string | null
          trial_start: string | null
          unit_amount_cents: number
          updated_at: string
          user_id: string | null
          variant_id: string | null
        }
        Insert: {
          at_risk?: boolean
          at_risk_reason?: string | null
          auto_finalize?: boolean
          billing_contact_email?: string | null
          billing_interval?: string | null
          billing_interval_count?: number
          cancel_at?: string | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          commitment_end?: string | null
          commitment_months?: number | null
          commitment_start?: string | null
          contract_id?: string | null
          contract_line?: number
          created_at?: string
          currency?: string
          current_period_end?: string | null
          current_period_start?: string | null
          customer_email?: string | null
          customer_name?: string | null
          ended_at?: string | null
          health_score?: number | null
          id?: string
          last_invoice_id?: string | null
          metadata?: Json
          next_invoice_date?: string | null
          partner_id?: string | null
          payment_terms?: string
          plan_id?: string | null
          po_number?: string | null
          product_id?: string | null
          product_name?: string | null
          provider?: string
          provider_customer_id?: string | null
          provider_price_id?: string | null
          provider_subscription_id?: string | null
          quantity?: number
          renewal_reminder_sent_at?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          trial_end?: string | null
          trial_start?: string | null
          unit_amount_cents?: number
          updated_at?: string
          user_id?: string | null
          variant_id?: string | null
        }
        Update: {
          at_risk?: boolean
          at_risk_reason?: string | null
          auto_finalize?: boolean
          billing_contact_email?: string | null
          billing_interval?: string | null
          billing_interval_count?: number
          cancel_at?: string | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          commitment_end?: string | null
          commitment_months?: number | null
          commitment_start?: string | null
          contract_id?: string | null
          contract_line?: number
          created_at?: string
          currency?: string
          current_period_end?: string | null
          current_period_start?: string | null
          customer_email?: string | null
          customer_name?: string | null
          ended_at?: string | null
          health_score?: number | null
          id?: string
          last_invoice_id?: string | null
          metadata?: Json
          next_invoice_date?: string | null
          partner_id?: string | null
          payment_terms?: string
          plan_id?: string | null
          po_number?: string | null
          product_id?: string | null
          product_name?: string | null
          provider?: string
          provider_customer_id?: string | null
          provider_price_id?: string | null
          provider_subscription_id?: string | null
          quantity?: number
          renewal_reminder_sent_at?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          trial_end?: string | null
          trial_start?: string | null
          unit_amount_cents?: number
          updated_at?: string
          user_id?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_last_invoice_id_fkey"
            columns: ["last_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      subsidiaries: {
        Row: {
          code: string
          country: string | null
          created_at: string
          currency: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          code: string
          country?: string | null
          created_at?: string
          currency: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          country?: string | null
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      support_agents: {
        Row: {
          created_at: string
          current_conversations: number
          id: string
          last_seen_at: string
          max_conversations: number
          status: string
          supported_channels: string[]
          updated_at: string
          user_id: string
          voice_enabled: boolean
          voice_mobile_number: string | null
          voice_provider: string | null
          voice_routing_mode: string
          voice_sip_password: string | null
          voice_sip_uri: string | null
          voice_sip_username: string | null
        }
        Insert: {
          created_at?: string
          current_conversations?: number
          id?: string
          last_seen_at?: string
          max_conversations?: number
          status?: string
          supported_channels?: string[]
          updated_at?: string
          user_id: string
          voice_enabled?: boolean
          voice_mobile_number?: string | null
          voice_provider?: string | null
          voice_routing_mode?: string
          voice_sip_password?: string | null
          voice_sip_uri?: string | null
          voice_sip_username?: string | null
        }
        Update: {
          created_at?: string
          current_conversations?: number
          id?: string
          last_seen_at?: string
          max_conversations?: number
          status?: string
          supported_channels?: string[]
          updated_at?: string
          user_id?: string
          voice_enabled?: boolean
          voice_mobile_number?: string | null
          voice_provider?: string | null
          voice_routing_mode?: string
          voice_sip_password?: string | null
          voice_sip_uri?: string | null
          voice_sip_username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_agents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_agents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      support_escalations: {
        Row: {
          ai_summary: string | null
          conversation_id: string
          created_at: string
          form_submission_id: string | null
          id: string
          priority: string
          reason: string
          resolved_at: string | null
          resolved_by: string | null
        }
        Insert: {
          ai_summary?: string | null
          conversation_id: string
          created_at?: string
          form_submission_id?: string | null
          id?: string
          priority?: string
          reason: string
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Update: {
          ai_summary?: string | null
          conversation_id?: string
          created_at?: string
          form_submission_id?: string | null
          id?: string
          priority?: string
          reason?: string
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_escalations_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_escalations_form_submission_id_fkey"
            columns: ["form_submission_id"]
            isOneToOne: false
            referencedRelation: "form_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_escalations_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_escalations_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_campaigns: {
        Row: {
          created_at: string
          delay_hours: number
          email_intro: string
          email_subject: string
          id: string
          is_active: boolean
          name: string
          template_id: string
          trigger: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          delay_hours?: number
          email_intro?: string
          email_subject?: string
          id?: string
          is_active?: boolean
          name: string
          template_id: string
          trigger?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          delay_hours?: number
          email_intro?: string
          email_subject?: string
          id?: string
          is_active?: boolean
          name?: string
          template_id?: string
          trigger?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_campaigns_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "survey_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_responses: {
        Row: {
          answers: Json
          campaign_id: string
          category: string | null
          comment: string | null
          created_at: string
          flowpilot_processed_at: string | null
          id: string
          lead_id: string | null
          passed: boolean | null
          points_earned: number | null
          recipient_email: string
          score: number | null
          send_id: string
          template_id: string
        }
        Insert: {
          answers?: Json
          campaign_id: string
          category?: string | null
          comment?: string | null
          created_at?: string
          flowpilot_processed_at?: string | null
          id?: string
          lead_id?: string | null
          passed?: boolean | null
          points_earned?: number | null
          recipient_email: string
          score?: number | null
          send_id: string
          template_id: string
        }
        Update: {
          answers?: Json
          campaign_id?: string
          category?: string | null
          comment?: string | null
          created_at?: string
          flowpilot_processed_at?: string | null
          id?: string
          lead_id?: string | null
          passed?: boolean | null
          points_earned?: number | null
          recipient_email?: string
          score?: number | null
          send_id?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_responses_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "survey_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_responses_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "survey_nps_stats"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "survey_responses_send_id_fkey"
            columns: ["send_id"]
            isOneToOne: false
            referencedRelation: "survey_sends"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_responses_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "survey_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_sends: {
        Row: {
          campaign_id: string
          created_at: string
          expires_at: string
          id: string
          lead_id: string | null
          opened_at: string | null
          recipient_email: string
          recipient_name: string | null
          related_entity_id: string | null
          related_entity_type: string | null
          responded_at: string | null
          sent_at: string | null
          token: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          expires_at?: string
          id?: string
          lead_id?: string | null
          opened_at?: string | null
          recipient_email: string
          recipient_name?: string | null
          related_entity_id?: string | null
          related_entity_type?: string | null
          responded_at?: string | null
          sent_at?: string | null
          token?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          lead_id?: string | null
          opened_at?: string | null
          recipient_email?: string
          recipient_name?: string | null
          related_entity_id?: string | null
          related_entity_type?: string | null
          responded_at?: string | null
          sent_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_sends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "survey_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_sends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "survey_nps_stats"
            referencedColumns: ["campaign_id"]
          },
        ]
      }
      survey_templates: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          kind: string
          max_points: number | null
          name: string
          pass_score: number | null
          questions: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          max_points?: number | null
          name: string
          pass_score?: number | null
          questions?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          max_points?: number | null
          name?: string
          pass_score?: number | null
          questions?: Json
          updated_at?: string
        }
        Relationships: []
      }
      tags: {
        Row: {
          color: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          scope: string
          slug: string
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          scope?: string
          slug: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          scope?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      tax_code_grids: {
        Row: {
          applies_to: string
          id: string
          sign: number
          tax_code_id: string
          tax_grid_id: string
        }
        Insert: {
          applies_to?: string
          id?: string
          sign?: number
          tax_code_id: string
          tax_grid_id: string
        }
        Update: {
          applies_to?: string
          id?: string
          sign?: number
          tax_code_id?: string
          tax_grid_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tax_code_grids_tax_code_id_fkey"
            columns: ["tax_code_id"]
            isOneToOne: false
            referencedRelation: "tax_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tax_code_grids_tax_grid_id_fkey"
            columns: ["tax_grid_id"]
            isOneToOne: false
            referencedRelation: "tax_grids"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_codes: {
        Row: {
          code: string
          computation: string
          created_at: string
          description: string | null
          id: string
          input_account_code: string | null
          is_active: boolean
          is_eu: boolean
          is_reverse_charge: boolean
          locale: string
          name: string
          output_account_code: string | null
          price_include: boolean
          rate_pct: number
          sequence: number
          tax_type: string
          updated_at: string
        }
        Insert: {
          code: string
          computation?: string
          created_at?: string
          description?: string | null
          id?: string
          input_account_code?: string | null
          is_active?: boolean
          is_eu?: boolean
          is_reverse_charge?: boolean
          locale?: string
          name: string
          output_account_code?: string | null
          price_include?: boolean
          rate_pct?: number
          sequence?: number
          tax_type?: string
          updated_at?: string
        }
        Update: {
          code?: string
          computation?: string
          created_at?: string
          description?: string | null
          id?: string
          input_account_code?: string | null
          is_active?: boolean
          is_eu?: boolean
          is_reverse_charge?: boolean
          locale?: string
          name?: string
          output_account_code?: string | null
          price_include?: boolean
          rate_pct?: number
          sequence?: number
          tax_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      tax_grids: {
        Row: {
          category: string
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          locale: string
          name: string
          sequence: number
        }
        Insert: {
          category?: string
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          locale?: string
          name: string
          sequence?: number
        }
        Update: {
          category?: string
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          locale?: string
          name?: string
          sequence?: number
        }
        Relationships: []
      }
      ticket_comments: {
        Row: {
          author_id: string | null
          author_name: string | null
          author_type: string
          content: string
          created_at: string
          id: string
          is_internal: boolean
          ticket_id: string
        }
        Insert: {
          author_id?: string | null
          author_name?: string | null
          author_type?: string
          content: string
          created_at?: string
          id?: string
          is_internal?: boolean
          ticket_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          author_type?: string
          content?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_comments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_escalation_rules: {
        Row: {
          action_notify: boolean
          action_raise_priority: string | null
          action_reassign_kind: string | null
          action_reassign_to: string | null
          age_field: string
          age_hours: number
          created_at: string
          id: string
          is_active: boolean
          match_priority: string | null
          match_status: string | null
          match_unassigned: boolean
          name: string
          updated_at: string
        }
        Insert: {
          action_notify?: boolean
          action_raise_priority?: string | null
          action_reassign_kind?: string | null
          action_reassign_to?: string | null
          age_field?: string
          age_hours?: number
          created_at?: string
          id?: string
          is_active?: boolean
          match_priority?: string | null
          match_status?: string | null
          match_unassigned?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          action_notify?: boolean
          action_raise_priority?: string | null
          action_reassign_kind?: string | null
          action_reassign_to?: string | null
          age_field?: string
          age_hours?: number
          created_at?: string
          id?: string
          is_active?: boolean
          match_priority?: string | null
          match_status?: string | null
          match_unassigned?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      ticket_team_members: {
        Row: {
          created_at: string
          id: string
          is_lead: boolean
          team_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_lead?: boolean
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_lead?: boolean
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "ticket_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_teams: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      ticket_time_entries: {
        Row: {
          billable: boolean
          created_at: string
          id: string
          minutes: number
          note: string | null
          started_at: string | null
          ticket_id: string
          user_id: string | null
          user_name: string | null
        }
        Insert: {
          billable?: boolean
          created_at?: string
          id?: string
          minutes: number
          note?: string | null
          started_at?: string | null
          ticket_id: string
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          billable?: boolean
          created_at?: string
          id?: string
          minutes?: number
          note?: string | null
          started_at?: string | null
          ticket_id?: string
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_time_entries_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          assigned_to: string | null
          category: Database["public"]["Enums"]["ticket_category"]
          closed_at: string | null
          company_id: string | null
          contact_email: string | null
          contact_name: string | null
          created_at: string
          created_by: string | null
          csat_survey_sent_at: string | null
          description: string | null
          id: string
          lead_id: string | null
          metadata: Json | null
          partner_id: string | null
          priority: Database["public"]["Enums"]["ticket_priority"]
          resolved_at: string | null
          sla_deadline: string | null
          sla_metric: string | null
          source: string
          source_id: string | null
          stage_id: string | null
          status: Database["public"]["Enums"]["ticket_status"]
          subject: string
          subscription_id: string | null
          suggested_kb_article_ids: string[]
          tags: string[]
          team_id: string | null
          ticket_number: string | null
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          category?: Database["public"]["Enums"]["ticket_category"]
          closed_at?: string | null
          company_id?: string | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          csat_survey_sent_at?: string | null
          description?: string | null
          id?: string
          lead_id?: string | null
          metadata?: Json | null
          partner_id?: string | null
          priority?: Database["public"]["Enums"]["ticket_priority"]
          resolved_at?: string | null
          sla_deadline?: string | null
          sla_metric?: string | null
          source?: string
          source_id?: string | null
          stage_id?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          subject: string
          subscription_id?: string | null
          suggested_kb_article_ids?: string[]
          tags?: string[]
          team_id?: string | null
          ticket_number?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          category?: Database["public"]["Enums"]["ticket_category"]
          closed_at?: string | null
          company_id?: string | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          csat_survey_sent_at?: string | null
          description?: string | null
          id?: string
          lead_id?: string | null
          metadata?: Json | null
          partner_id?: string | null
          priority?: Database["public"]["Enums"]["ticket_priority"]
          resolved_at?: string | null
          sla_deadline?: string | null
          sla_metric?: string | null
          source?: string
          source_id?: string | null
          stage_id?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          subject?: string
          subscription_id?: string | null
          suggested_kb_article_ids?: string[]
          tags?: string[]
          team_id?: string | null
          ticket_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tickets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "ticket_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      time_entries: {
        Row: {
          approval_notes: string | null
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          category: string
          cost_rate_cents: number | null
          created_at: string
          description: string | null
          employee_id: string | null
          entry_date: string
          hours: number
          id: string
          invoice_id: string | null
          is_billable: boolean | null
          is_invoiced: boolean | null
          overtime_hours: number
          project_id: string
          task_id: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          approval_notes?: string | null
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          category?: string
          cost_rate_cents?: number | null
          created_at?: string
          description?: string | null
          employee_id?: string | null
          entry_date?: string
          hours?: number
          id?: string
          invoice_id?: string | null
          is_billable?: boolean | null
          is_invoiced?: boolean | null
          overtime_hours?: number
          project_id: string
          task_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          approval_notes?: string | null
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          category?: string
          cost_rate_cents?: number | null
          created_at?: string
          description?: string | null
          employee_id?: string | null
          entry_date?: string
          hours?: number
          id?: string
          invoice_id?: string | null
          is_billable?: boolean | null
          is_invoiced?: boolean | null
          overtime_hours?: number
          project_id?: string
          task_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      timesheet_period_locks: {
        Row: {
          fiscal_year: number
          id: string
          locked_at: string
          locked_by: string | null
          notes: string | null
          period_month: number
        }
        Insert: {
          fiscal_year: number
          id?: string
          locked_at?: string
          locked_by?: string | null
          notes?: string | null
          period_month: number
        }
        Update: {
          fiscal_year?: number
          id?: string
          locked_at?: string
          locked_by?: string | null
          notes?: string | null
          period_month?: number
        }
        Relationships: []
      }
      tolerance_policies: {
        Row: {
          created_at: string
          currency: string
          entity_type: string
          id: string
          is_active: boolean
          max_absolute_variance_cents: number | null
          max_price_variance_pct: number
          max_qty_variance_pct: number
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          currency?: string
          entity_type?: string
          id?: string
          is_active?: boolean
          max_absolute_variance_cents?: number | null
          max_price_variance_pct?: number
          max_qty_variance_pct?: number
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          entity_type?: string
          id?: string
          is_active?: boolean
          max_absolute_variance_cents?: number | null
          max_price_variance_pct?: number
          max_qty_variance_pct?: number
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      training_courses: {
        Row: {
          category: string | null
          cost_cents: number
          created_at: string
          currency: string
          description: string | null
          duration_hours: number | null
          id: string
          is_active: boolean
          mandatory: boolean
          provider: string | null
          title: string
          updated_at: string
          url: string | null
          valid_months: number | null
        }
        Insert: {
          category?: string | null
          cost_cents?: number
          created_at?: string
          currency?: string
          description?: string | null
          duration_hours?: number | null
          id?: string
          is_active?: boolean
          mandatory?: boolean
          provider?: string | null
          title: string
          updated_at?: string
          url?: string | null
          valid_months?: number | null
        }
        Update: {
          category?: string | null
          cost_cents?: number
          created_at?: string
          currency?: string
          description?: string | null
          duration_hours?: number | null
          id?: string
          is_active?: boolean
          mandatory?: boolean
          provider?: string | null
          title?: string
          updated_at?: string
          url?: string | null
          valid_months?: number | null
        }
        Relationships: []
      }
      training_enrollments: {
        Row: {
          completed_at: string | null
          course_id: string
          due_date: string | null
          employee_id: string
          enrolled_at: string
          id: string
          notes: string | null
          score: string | null
          status: string
        }
        Insert: {
          completed_at?: string | null
          course_id: string
          due_date?: string | null
          employee_id: string
          enrolled_at?: string
          id?: string
          notes?: string | null
          score?: string | null
          status?: string
        }
        Update: {
          completed_at?: string | null
          course_id?: string
          due_date?: string | null
          employee_id?: string
          enrolled_at?: string
          id?: string
          notes?: string | null
          score?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "training_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_enrollments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      trash_sources: {
        Row: {
          created_at: string
          deleted_at_column: string
          deleted_by_column: string | null
          deleted_marker_column: string
          deleted_marker_value: string
          enabled: boolean
          history_table: string
          identity_column: string
          kind: string
          label: string
          live_identity_column: string | null
          live_table: string | null
          module_key: string
          preview_column: string
          preview_fallback_column: string | null
          preview_kind: string
          restore_requires_admin: boolean
          restore_rpc: string | null
          sort_order: number
          source_key: string
          subtitle_column: string | null
          title_column: string
        }
        Insert: {
          created_at?: string
          deleted_at_column: string
          deleted_by_column?: string | null
          deleted_marker_column?: string
          deleted_marker_value?: string
          enabled?: boolean
          history_table: string
          identity_column: string
          kind: string
          label: string
          live_identity_column?: string | null
          live_table?: string | null
          module_key: string
          preview_column: string
          preview_fallback_column?: string | null
          preview_kind?: string
          restore_requires_admin?: boolean
          restore_rpc?: string | null
          sort_order?: number
          source_key: string
          subtitle_column?: string | null
          title_column: string
        }
        Update: {
          created_at?: string
          deleted_at_column?: string
          deleted_by_column?: string | null
          deleted_marker_column?: string
          deleted_marker_value?: string
          enabled?: boolean
          history_table?: string
          identity_column?: string
          kind?: string
          label?: string
          live_identity_column?: string | null
          live_table?: string | null
          module_key?: string
          preview_column?: string
          preview_fallback_column?: string | null
          preview_kind?: string
          restore_requires_admin?: boolean
          restore_rpc?: string | null
          sort_order?: number
          source_key?: string
          subtitle_column?: string | null
          title_column?: string
        }
        Relationships: []
      }
      uom_categories: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      uoms: {
        Row: {
          category_id: string
          code: string | null
          created_at: string
          factor: number
          id: string
          is_active: boolean
          is_reference: boolean
          name: string
        }
        Insert: {
          category_id: string
          code?: string | null
          created_at?: string
          factor?: number
          id?: string
          is_active?: boolean
          is_reference?: boolean
          name: string
        }
        Update: {
          category_id?: string
          code?: string | null
          created_at?: string
          factor?: number
          id?: string
          is_active?: boolean
          is_reference?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "uoms_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "uom_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      user_dashboard_layouts: {
        Row: {
          created_at: string
          preset_key: string
          updated_at: string
          user_id: string
          widgets: Json
        }
        Insert: {
          created_at?: string
          preset_key: string
          updated_at?: string
          user_id: string
          widgets?: Json
        }
        Update: {
          created_at?: string
          preset_key?: string
          updated_at?: string
          user_id?: string
          widgets?: Json
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      utm_attributions: {
        Row: {
          conversion_id: string | null
          conversion_kind: string | null
          id: string
          landing_url: string | null
          occurred_at: string
          referrer: string | null
          session_id: string | null
          touch_type: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          visitor_id: string | null
        }
        Insert: {
          conversion_id?: string | null
          conversion_kind?: string | null
          id?: string
          landing_url?: string | null
          occurred_at?: string
          referrer?: string | null
          session_id?: string | null
          touch_type?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          visitor_id?: string | null
        }
        Update: {
          conversion_id?: string | null
          conversion_kind?: string | null
          id?: string
          landing_url?: string | null
          occurred_at?: string
          referrer?: string | null
          session_id?: string | null
          touch_type?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      vacation_policies: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          max_carry_over_days: number
          min_age: number
          min_tenure_years: number
          name: string
          priority: number
          updated_at: string
          vacation_days: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          max_carry_over_days?: number
          min_age?: number
          min_tenure_years?: number
          name: string
          priority?: number
          updated_at?: string
          vacation_days: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          max_carry_over_days?: number
          min_age?: number
          min_tenure_years?: number
          name?: string
          priority?: number
          updated_at?: string
          vacation_days?: number
        }
        Relationships: []
      }
      vendor_credit_memos: {
        Row: {
          amount_cents: number
          applied_at: string | null
          created_at: string
          created_by: string | null
          credit_date: string
          credit_number: string
          currency: string
          dispute_id: string | null
          id: string
          journal_entry_id: string | null
          notes: string | null
          partner_id: string | null
          reason: string | null
          status: string
          updated_at: string
          vendor_id: string
          vendor_invoice_id: string | null
        }
        Insert: {
          amount_cents: number
          applied_at?: string | null
          created_at?: string
          created_by?: string | null
          credit_date?: string
          credit_number: string
          currency?: string
          dispute_id?: string | null
          id?: string
          journal_entry_id?: string | null
          notes?: string | null
          partner_id?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
          vendor_id: string
          vendor_invoice_id?: string | null
        }
        Update: {
          amount_cents?: number
          applied_at?: string | null
          created_at?: string
          created_by?: string | null
          credit_date?: string
          credit_number?: string
          currency?: string
          dispute_id?: string | null
          id?: string
          journal_entry_id?: string | null
          notes?: string | null
          partner_id?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
          vendor_id?: string
          vendor_invoice_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_credit_memos_dispute_id_fkey"
            columns: ["dispute_id"]
            isOneToOne: false
            referencedRelation: "vendor_invoice_disputes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_credit_memos_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_credit_memos_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_credit_memos_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_credit_memos_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_credit_memos_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "vendor_credit_memos_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_credit_memos_vendor_invoice_id_fkey"
            columns: ["vendor_invoice_id"]
            isOneToOne: false
            referencedRelation: "vendor_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_invoice_disputes: {
        Row: {
          created_at: string
          disputed_amount_cents: number | null
          id: string
          opened_at: string
          opened_by: string | null
          reason: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          updated_at: string
          vendor_invoice_id: string
        }
        Insert: {
          created_at?: string
          disputed_amount_cents?: number | null
          id?: string
          opened_at?: string
          opened_by?: string | null
          reason: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
          vendor_invoice_id: string
        }
        Update: {
          created_at?: string
          disputed_amount_cents?: number | null
          id?: string
          opened_at?: string
          opened_by?: string | null
          reason?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
          vendor_invoice_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_invoice_disputes_vendor_invoice_id_fkey"
            columns: ["vendor_invoice_id"]
            isOneToOne: false
            referencedRelation: "vendor_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_invoices: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          currency: string
          due_date: string | null
          id: string
          invoice_date: string
          invoice_number: string
          match_status: string
          notes: string | null
          paid_at: string | null
          partner_bank_id: string | null
          partner_id: string | null
          purchase_order_id: string | null
          status: string
          subtotal_cents: number
          tax_cents: number
          total_cents: number
          updated_at: string
          variance_cents: number
          variance_notes: string | null
          vendor_id: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          due_date?: string | null
          id?: string
          invoice_date?: string
          invoice_number: string
          match_status?: string
          notes?: string | null
          paid_at?: string | null
          partner_bank_id?: string | null
          partner_id?: string | null
          purchase_order_id?: string | null
          status?: string
          subtotal_cents?: number
          tax_cents?: number
          total_cents?: number
          updated_at?: string
          variance_cents?: number
          variance_notes?: string | null
          vendor_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          due_date?: string | null
          id?: string
          invoice_date?: string
          invoice_number?: string
          match_status?: string
          notes?: string | null
          paid_at?: string | null
          partner_bank_id?: string | null
          partner_id?: string | null
          purchase_order_id?: string | null
          status?: string
          subtotal_cents?: number
          tax_cents?: number
          total_cents?: number
          updated_at?: string
          variance_cents?: number
          variance_notes?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_invoices_partner_bank_id_fkey"
            columns: ["partner_bank_id"]
            isOneToOne: false
            referencedRelation: "partner_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_invoices_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "vendor_invoices_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_products: {
        Row: {
          created_at: string
          currency: string
          id: string
          is_preferred: boolean
          lead_time_days: number | null
          min_order_quantity: number | null
          notes: string | null
          partner_id: string | null
          price_tier_min_qty: number
          product_id: string
          unit_price_cents: number
          updated_at: string
          valid_from: string | null
          valid_until: string | null
          vendor_id: string
          vendor_sku: string | null
        }
        Insert: {
          created_at?: string
          currency?: string
          id?: string
          is_preferred?: boolean
          lead_time_days?: number | null
          min_order_quantity?: number | null
          notes?: string | null
          partner_id?: string | null
          price_tier_min_qty?: number
          product_id: string
          unit_price_cents?: number
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
          vendor_id: string
          vendor_sku?: string | null
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          is_preferred?: boolean
          lead_time_days?: number | null
          min_order_quantity?: number | null
          notes?: string | null
          partner_id?: string | null
          price_tier_min_qty?: number
          product_id?: string
          unit_price_cents?: number
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
          vendor_id?: string
          vendor_sku?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_products_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_products_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_products_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_products_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_products_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "vendor_products_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          address: string | null
          created_at: string
          created_by: string | null
          currency: string
          default_account_code: string | null
          default_description: string | null
          default_vat_code: string | null
          email: string | null
          id: string
          is_active: boolean
          last_used_template_id: string | null
          manual_rating: number | null
          name: string
          notes: string | null
          payment_terms: string | null
          phone: string | null
          rating_notes: string | null
          updated_at: string
          website: string | null
        }
        Insert: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          default_account_code?: string | null
          default_description?: string | null
          default_vat_code?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          last_used_template_id?: string | null
          manual_rating?: number | null
          name: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          rating_notes?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          default_account_code?: string | null
          default_description?: string | null
          default_vat_code?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          last_used_template_id?: string | null
          manual_rating?: number | null
          name?: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          rating_notes?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendors_last_used_template_id_fkey"
            columns: ["last_used_template_id"]
            isOneToOne: false
            referencedRelation: "accounting_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      visitor_identities: {
        Row: {
          created_at: string
          first_seen_at: string
          id: string
          identification_source: string | null
          identified_at: string
          lead_id: string | null
          metadata: Json
          updated_at: string
          visitor_id: string
        }
        Insert: {
          created_at?: string
          first_seen_at?: string
          id?: string
          identification_source?: string | null
          identified_at?: string
          lead_id?: string | null
          metadata?: Json
          updated_at?: string
          visitor_id: string
        }
        Update: {
          created_at?: string
          first_seen_at?: string
          id?: string
          identification_source?: string | null
          identified_at?: string
          lead_id?: string | null
          metadata?: Json
          updated_at?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visitor_identities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      visitor_signals: {
        Row: {
          created_at: string
          evidence: Json
          fired_at: string
          id: string
          lead_id: string | null
          reason: string | null
          rule_id: string | null
          score_delta: number
          signal_name: string
          signal_type: string
          visitor_id: string | null
        }
        Insert: {
          created_at?: string
          evidence?: Json
          fired_at?: string
          id?: string
          lead_id?: string | null
          reason?: string | null
          rule_id?: string | null
          score_delta?: number
          signal_name: string
          signal_type: string
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          evidence?: Json
          fired_at?: string
          id?: string
          lead_id?: string | null
          reason?: string | null
          rule_id?: string | null
          score_delta?: number
          signal_name?: string
          signal_type?: string
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "visitor_signals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_calls: {
        Row: {
          agent_id: string | null
          ai_handled: boolean
          ai_summary: string | null
          answered_at: string | null
          callback_completed_at: string | null
          callback_scheduled_at: string | null
          callback_status: Database["public"]["Enums"]["voice_callback_status"]
          conversation_id: string | null
          created_at: string
          direction: Database["public"]["Enums"]["voice_call_direction"]
          duration_seconds: number | null
          ended_at: string | null
          from_number: string
          id: string
          live_transcript: Json
          metadata: Json
          provider: string
          provider_call_id: string | null
          recording_duration_seconds: number | null
          recording_url: string | null
          started_at: string
          status: Database["public"]["Enums"]["voice_call_status"]
          to_number: string
          transcript: string | null
          updated_at: string
          voicemail: boolean
        }
        Insert: {
          agent_id?: string | null
          ai_handled?: boolean
          ai_summary?: string | null
          answered_at?: string | null
          callback_completed_at?: string | null
          callback_scheduled_at?: string | null
          callback_status?: Database["public"]["Enums"]["voice_callback_status"]
          conversation_id?: string | null
          created_at?: string
          direction: Database["public"]["Enums"]["voice_call_direction"]
          duration_seconds?: number | null
          ended_at?: string | null
          from_number: string
          id?: string
          live_transcript?: Json
          metadata?: Json
          provider: string
          provider_call_id?: string | null
          recording_duration_seconds?: number | null
          recording_url?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["voice_call_status"]
          to_number: string
          transcript?: string | null
          updated_at?: string
          voicemail?: boolean
        }
        Update: {
          agent_id?: string | null
          ai_handled?: boolean
          ai_summary?: string | null
          answered_at?: string | null
          callback_completed_at?: string | null
          callback_scheduled_at?: string | null
          callback_status?: Database["public"]["Enums"]["voice_callback_status"]
          conversation_id?: string | null
          created_at?: string
          direction?: Database["public"]["Enums"]["voice_call_direction"]
          duration_seconds?: number | null
          ended_at?: string | null
          from_number?: string
          id?: string
          live_transcript?: Json
          metadata?: Json
          provider?: string
          provider_call_id?: string | null
          recording_duration_seconds?: number | null
          recording_url?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["voice_call_status"]
          to_number?: string
          transcript?: string | null
          updated_at?: string
          voicemail?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "voice_calls_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "support_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_calls_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      voicemail_messages: {
        Row: {
          ai_model_used: string | null
          analyzed_at: string | null
          audio_url: string | null
          callback_requested: boolean
          contact_phone: string | null
          conversation_id: string | null
          created_at: string
          duration_seconds: number | null
          id: string
          intent: string | null
          sentiment: string | null
          summary: string | null
          transcribed_at: string | null
          transcript_status: string
          transcript_text: string | null
        }
        Insert: {
          ai_model_used?: string | null
          analyzed_at?: string | null
          audio_url?: string | null
          callback_requested?: boolean
          contact_phone?: string | null
          conversation_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          intent?: string | null
          sentiment?: string | null
          summary?: string | null
          transcribed_at?: string | null
          transcript_status?: string
          transcript_text?: string | null
        }
        Update: {
          ai_model_used?: string | null
          analyzed_at?: string | null
          audio_url?: string | null
          callback_requested?: boolean
          contact_phone?: string | null
          conversation_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          intent?: string | null
          sentiment?: string | null
          summary?: string | null
          transcribed_at?: string | null
          transcript_status?: string
          transcript_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "voicemail_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_logs: {
        Row: {
          created_at: string
          duration_ms: number | null
          error_message: string | null
          event: Database["public"]["Enums"]["webhook_event"]
          id: string
          payload: Json
          response_body: string | null
          response_status: number | null
          success: boolean
          webhook_id: string
        }
        Insert: {
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          event: Database["public"]["Enums"]["webhook_event"]
          id?: string
          payload: Json
          response_body?: string | null
          response_status?: number | null
          success?: boolean
          webhook_id: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          event?: Database["public"]["Enums"]["webhook_event"]
          id?: string
          payload?: Json
          response_body?: string | null
          response_status?: number | null
          success?: boolean
          webhook_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_logs_webhook_id_fkey"
            columns: ["webhook_id"]
            isOneToOne: false
            referencedRelation: "webhooks"
            referencedColumns: ["id"]
          },
        ]
      }
      webhooks: {
        Row: {
          created_at: string
          created_by: string | null
          events: Database["public"]["Enums"]["webhook_event"][]
          failure_count: number | null
          headers: Json | null
          id: string
          is_active: boolean
          last_triggered_at: string | null
          name: string
          secret: string | null
          updated_at: string
          url: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          events?: Database["public"]["Enums"]["webhook_event"][]
          failure_count?: number | null
          headers?: Json | null
          id?: string
          is_active?: boolean
          last_triggered_at?: string | null
          name: string
          secret?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          events?: Database["public"]["Enums"]["webhook_event"][]
          failure_count?: number | null
          headers?: Json | null
          id?: string
          is_active?: boolean
          last_triggered_at?: string | null
          name?: string
          secret?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      webinar_registrations: {
        Row: {
          attended: boolean
          email: string
          follow_up_sent: boolean
          id: string
          lead_id: string | null
          name: string
          phone: string | null
          registered_at: string
          reminder_confirm_sent_at: string | null
          reminder_post_sent_at: string | null
          reminder_t1_sent_at: string | null
          reminder_t24_sent_at: string | null
          webinar_id: string
        }
        Insert: {
          attended?: boolean
          email: string
          follow_up_sent?: boolean
          id?: string
          lead_id?: string | null
          name: string
          phone?: string | null
          registered_at?: string
          reminder_confirm_sent_at?: string | null
          reminder_post_sent_at?: string | null
          reminder_t1_sent_at?: string | null
          reminder_t24_sent_at?: string | null
          webinar_id: string
        }
        Update: {
          attended?: boolean
          email?: string
          follow_up_sent?: boolean
          id?: string
          lead_id?: string | null
          name?: string
          phone?: string | null
          registered_at?: string
          reminder_confirm_sent_at?: string | null
          reminder_post_sent_at?: string | null
          reminder_t1_sent_at?: string | null
          reminder_t24_sent_at?: string | null
          webinar_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webinar_registrations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webinar_registrations_webinar_id_fkey"
            columns: ["webinar_id"]
            isOneToOne: false
            referencedRelation: "webinars"
            referencedColumns: ["id"]
          },
        ]
      }
      webinars: {
        Row: {
          agenda: string | null
          cover_image: string | null
          created_at: string
          created_by: string | null
          date: string
          description: string | null
          duration_minutes: number
          id: string
          max_attendees: number | null
          meeting_url: string | null
          platform: string
          recording_url: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          agenda?: string | null
          cover_image?: string | null
          created_at?: string
          created_by?: string | null
          date: string
          description?: string | null
          duration_minutes?: number
          id?: string
          max_attendees?: number | null
          meeting_url?: string | null
          platform?: string
          recording_url?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          agenda?: string | null
          cover_image?: string | null
          created_at?: string
          created_by?: string | null
          date?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          max_attendees?: number | null
          meeting_url?: string | null
          platform?: string
          recording_url?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      webmeet_rooms: {
        Row: {
          created_at: string
          ended_at: string | null
          expires_at: string | null
          host_user_id: string | null
          id: string
          is_locked: boolean
          max_participants: number
          name: string | null
          password: string | null
          recording_enabled: boolean
          settings: Json
          slug: string
          updated_at: string
          waiting_room: boolean
        }
        Insert: {
          created_at?: string
          ended_at?: string | null
          expires_at?: string | null
          host_user_id?: string | null
          id?: string
          is_locked?: boolean
          max_participants?: number
          name?: string | null
          password?: string | null
          recording_enabled?: boolean
          settings?: Json
          slug: string
          updated_at?: string
          waiting_room?: boolean
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          expires_at?: string | null
          host_user_id?: string | null
          id?: string
          is_locked?: boolean
          max_participants?: number
          name?: string | null
          password?: string | null
          recording_enabled?: boolean
          settings?: Json
          slug?: string
          updated_at?: string
          waiting_room?: boolean
        }
        Relationships: []
      }
      wiki_page_revisions: {
        Row: {
          action: string
          content_md: string
          edited_by: string | null
          edited_by_agent: string | null
          id: string
          revised_at: string
          revision_no: number
          slug: string
          title: string
        }
        Insert: {
          action?: string
          content_md: string
          edited_by?: string | null
          edited_by_agent?: string | null
          id?: string
          revised_at?: string
          revision_no: number
          slug: string
          title: string
        }
        Update: {
          action?: string
          content_md?: string
          edited_by?: string | null
          edited_by_agent?: string | null
          id?: string
          revised_at?: string
          revision_no?: number
          slug?: string
          title?: string
        }
        Relationships: []
      }
      wiki_pages: {
        Row: {
          all_tags: string[]
          content_md: string
          created_at: string
          created_by: string | null
          created_by_agent: string | null
          editable_by: string
          parent_slug: string | null
          slug: string
          tags: string[]
          title: string
          updated_at: string
          updated_by: string | null
          updated_by_agent: string | null
          visibility: string
        }
        Insert: {
          content_md?: string
          created_at?: string
          created_by?: string | null
          created_by_agent?: string | null
          editable_by?: string
          parent_slug?: string | null
          slug: string
          tags?: string[]
          title: string
          updated_at?: string
          updated_by?: string | null
          updated_by_agent?: string | null
          visibility?: string
        }
        Update: {
          content_md?: string
          created_at?: string
          created_by?: string | null
          created_by_agent?: string | null
          editable_by?: string
          parent_slug?: string | null
          slug?: string
          tags?: string[]
          title?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_agent?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "wiki_pages_parent_fk"
            columns: ["parent_slug"]
            isOneToOne: false
            referencedRelation: "wiki_pages"
            referencedColumns: ["slug"]
          },
        ]
      }
      wishlist_items: {
        Row: {
          created_at: string
          id: string
          product_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      work_centers: {
        Row: {
          capacity_per_hour: number | null
          code: string
          cost_per_hour_cents: number
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          capacity_per_hour?: number | null
          code: string
          cost_per_hour_cents?: number
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          capacity_per_hour?: number | null
          code?: string
          cost_per_hour_cents?: number
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      analytic_account_balances: {
        Row: {
          account_type: string | null
          analytic_account_id: string | null
          balance_cents: number | null
          code: string | null
          first_entry: string | null
          last_entry: string | null
          line_count: number | null
          name: string | null
          project_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytic_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_obligations_with_status: {
        Row: {
          contract_id: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string | null
          is_overdue: boolean | null
          met_at: string | null
          met_by: string | null
          notes: string | null
          responsible: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          contract_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string | null
          is_overdue?: never
          met_at?: string | null
          met_by?: string | null
          notes?: string | null
          responsible?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          contract_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string | null
          is_overdue?: never
          met_at?: string | null
          met_by?: string | null
          notes?: string | null
          responsible?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_obligations_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      peer_invitation_tree: {
        Row: {
          created_at: string | null
          depth: number | null
          id: string | null
          invited_by_peer_id: string | null
          name: string | null
          path: string[] | null
          status: string | null
          toolset_groups: string[] | null
        }
        Relationships: []
      }
      platform_test_runs_latest: {
        Row: {
          category: string | null
          duration_ms: number | null
          error: string | null
          failed: number | null
          module: string | null
          passed: number | null
          scope: string | null
          skipped: number | null
          started_at: string | null
          status: string | null
          suite_id: string | null
          suite_title: string | null
          total: number | null
          triggered_by: string | null
        }
        Relationships: []
      }
      profiles_public: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          full_name: string | null
          id: string | null
          show_as_author: boolean | null
          title: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          full_name?: string | null
          id?: string | null
          show_as_author?: boolean | null
          title?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          full_name?: string | null
          id?: string | null
          show_as_author?: boolean | null
          title?: string | null
        }
        Relationships: []
      }
      returns_awaiting_inspection: {
        Row: {
          lines: number | null
          lines_not_in_stock: number | null
          qty_off_the_books: number | null
          received_at: string | null
          return_id: string | null
          rma_number: string | null
          waiting: string | null
        }
        Relationships: []
      }
      survey_nps_stats: {
        Row: {
          avg_score: number | null
          campaign_id: string | null
          campaign_name: string | null
          detractors: number | null
          nps_score: number | null
          passives: number | null
          promoters: number | null
          total_responses: number | null
        }
        Relationships: []
      }
      v_contacts: {
        Row: {
          active: boolean | null
          city: string | null
          commercial_partner_id: string | null
          company_registry: string | null
          country_code: string | null
          created_at: string | null
          currency: string | null
          customer_rank: number | null
          email: string | null
          id: string | null
          is_company: boolean | null
          name: string | null
          notes: string | null
          parent_id: string | null
          payment_terms: string | null
          phone: string | null
          postal_code: string | null
          source_company_id: string | null
          source_lead_id: string | null
          source_vendor_id: string | null
          street: string | null
          street2: string | null
          supplier_rank: number | null
          type: string | null
          updated_at: string | null
          vat: string | null
          website: string | null
        }
        Insert: {
          active?: boolean | null
          city?: string | null
          commercial_partner_id?: string | null
          company_registry?: string | null
          country_code?: string | null
          created_at?: string | null
          currency?: string | null
          customer_rank?: number | null
          email?: string | null
          id?: string | null
          is_company?: boolean | null
          name?: string | null
          notes?: string | null
          parent_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          source_company_id?: string | null
          source_lead_id?: string | null
          source_vendor_id?: string | null
          street?: string | null
          street2?: string | null
          supplier_rank?: number | null
          type?: string | null
          updated_at?: string | null
          vat?: string | null
          website?: string | null
        }
        Update: {
          active?: boolean | null
          city?: string | null
          commercial_partner_id?: string | null
          company_registry?: string | null
          country_code?: string | null
          created_at?: string | null
          currency?: string | null
          customer_rank?: number | null
          email?: string | null
          id?: string | null
          is_company?: boolean | null
          name?: string | null
          notes?: string | null
          parent_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          source_company_id?: string | null
          source_lead_id?: string | null
          source_vendor_id?: string | null
          street?: string | null
          street2?: string | null
          supplier_rank?: number | null
          type?: string | null
          updated_at?: string | null
          vat?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_company_id_fkey"
            columns: ["source_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_lead_id_fkey"
            columns: ["source_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_vendor_id_fkey"
            columns: ["source_vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "partners_source_vendor_id_fkey"
            columns: ["source_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      v_customers: {
        Row: {
          active: boolean | null
          city: string | null
          commercial_partner_id: string | null
          company_registry: string | null
          country_code: string | null
          created_at: string | null
          currency: string | null
          customer_rank: number | null
          email: string | null
          id: string | null
          is_company: boolean | null
          name: string | null
          notes: string | null
          parent_id: string | null
          payment_terms: string | null
          phone: string | null
          postal_code: string | null
          source_company_id: string | null
          source_lead_id: string | null
          source_vendor_id: string | null
          street: string | null
          street2: string | null
          supplier_rank: number | null
          type: string | null
          updated_at: string | null
          vat: string | null
          website: string | null
        }
        Insert: {
          active?: boolean | null
          city?: string | null
          commercial_partner_id?: string | null
          company_registry?: string | null
          country_code?: string | null
          created_at?: string | null
          currency?: string | null
          customer_rank?: number | null
          email?: string | null
          id?: string | null
          is_company?: boolean | null
          name?: string | null
          notes?: string | null
          parent_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          source_company_id?: string | null
          source_lead_id?: string | null
          source_vendor_id?: string | null
          street?: string | null
          street2?: string | null
          supplier_rank?: number | null
          type?: string | null
          updated_at?: string | null
          vat?: string | null
          website?: string | null
        }
        Update: {
          active?: boolean | null
          city?: string | null
          commercial_partner_id?: string | null
          company_registry?: string | null
          country_code?: string | null
          created_at?: string | null
          currency?: string | null
          customer_rank?: number | null
          email?: string | null
          id?: string | null
          is_company?: boolean | null
          name?: string | null
          notes?: string | null
          parent_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          source_company_id?: string | null
          source_lead_id?: string | null
          source_vendor_id?: string | null
          street?: string | null
          street2?: string | null
          supplier_rank?: number | null
          type?: string | null
          updated_at?: string | null
          vat?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_company_id_fkey"
            columns: ["source_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_lead_id_fkey"
            columns: ["source_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_vendor_id_fkey"
            columns: ["source_vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "partners_source_vendor_id_fkey"
            columns: ["source_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      v_expiring_lots: {
        Row: {
          days_until_expiry: number | null
          expiry_date: string | null
          lot_id: string | null
          lot_number: string | null
          on_hand_qty: number | null
          product_id: string | null
          product_name: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_lots_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      v_partner_ledger: {
        Row: {
          account_code: string | null
          balance_cents: number | null
          credit_cents: number | null
          debit_cents: number | null
          last_entry_date: string | null
          line_count: number | null
          partner_id: string | null
          partner_ledger_role: string | null
          partner_name: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_entry_lines_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      v_vendor_scorecard: {
        Row: {
          delivered_count: number | null
          invoice_count: number | null
          is_active: boolean | null
          manual_rating: number | null
          name: string | null
          on_time_count: number | null
          on_time_pct: number | null
          po_count: number | null
          rating_notes: string | null
          variance_invoice_count: number | null
          variance_pct: number | null
          vendor_id: string | null
        }
        Relationships: []
      }
      v_vendors: {
        Row: {
          active: boolean | null
          city: string | null
          commercial_partner_id: string | null
          company_registry: string | null
          country_code: string | null
          created_at: string | null
          currency: string | null
          customer_rank: number | null
          email: string | null
          id: string | null
          is_company: boolean | null
          name: string | null
          notes: string | null
          parent_id: string | null
          payment_terms: string | null
          phone: string | null
          postal_code: string | null
          source_company_id: string | null
          source_lead_id: string | null
          source_vendor_id: string | null
          street: string | null
          street2: string | null
          supplier_rank: number | null
          type: string | null
          updated_at: string | null
          vat: string | null
          website: string | null
        }
        Insert: {
          active?: boolean | null
          city?: string | null
          commercial_partner_id?: string | null
          company_registry?: string | null
          country_code?: string | null
          created_at?: string | null
          currency?: string | null
          customer_rank?: number | null
          email?: string | null
          id?: string | null
          is_company?: boolean | null
          name?: string | null
          notes?: string | null
          parent_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          source_company_id?: string | null
          source_lead_id?: string | null
          source_vendor_id?: string | null
          street?: string | null
          street2?: string | null
          supplier_rank?: number | null
          type?: string | null
          updated_at?: string | null
          vat?: string | null
          website?: string | null
        }
        Update: {
          active?: boolean | null
          city?: string | null
          commercial_partner_id?: string | null
          company_registry?: string | null
          country_code?: string | null
          created_at?: string | null
          currency?: string | null
          customer_rank?: number | null
          email?: string | null
          id?: string | null
          is_company?: boolean | null
          name?: string | null
          notes?: string | null
          parent_id?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          source_company_id?: string | null
          source_lead_id?: string | null
          source_vendor_id?: string | null
          street?: string | null
          street2?: string | null
          supplier_rank?: number | null
          type?: string | null
          updated_at?: string | null
          vat?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_commercial_partner_id_fkey"
            columns: ["commercial_partner_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_company_id_fkey"
            columns: ["source_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_lead_id_fkey"
            columns: ["source_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partners_source_vendor_id_fkey"
            columns: ["source_vendor_id"]
            isOneToOne: false
            referencedRelation: "v_vendor_scorecard"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "partners_source_vendor_id_fkey"
            columns: ["source_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _contract_template_unrendered_tokens: {
        Args: { p_body: string }
        Returns: Json
      }
      _demo_register_row: {
        Args: { p_row_id: string; p_run_id: string; p_table_name: string }
        Returns: undefined
      }
      _ensure_manual_journal: { Args: never; Returns: string }
      _flatten_skill_schema: { Args: { td: Json }; Returns: Json }
      _fmt_amount_sv: { Args: { p_cents: number }; Returns: string }
      _fmt_qty_sv: { Args: { p_qty: number }; Returns: string }
      _global_search_internal: {
        Args: { result_limit?: number; search_query: string }
        Returns: {
          entity_id: string
          entity_type: string
          rank: number
          subtitle: string
          title: string
          url: string
        }[]
      }
      _platform_base_url: { Args: never; Returns: string }
      _resolve_flowtable_base: { Args: { p_base: string }; Returns: string }
      _resolve_flowtable_table: {
        Args: { p_base?: string; p_table: string }
        Returns: string
      }
      _resolve_profile: {
        Args: { p_who: string }
        Returns: {
          user_email: string
          user_id: string
        }[]
      }
      _site_template_structure_report: {
        Args: { p_template: Json }
        Returns: Json
      }
      _upsert_quant: {
        Args: {
          _delta: number
          _location_id: string
          _lot_id: string
          _product_id: string
        }
        Returns: undefined
      }
      abc_analysis_report: {
        Args: { p_days?: number }
        Returns: {
          abc_class: string
          is_slow_mover: boolean
          product_id: string
          product_name: string
          units_out: number
          value_out_cents: number
        }[]
      }
      account_for: { Args: { p_role: string }; Returns: string }
      acknowledge_integration_health: {
        Args: { p_notice_id?: string }
        Returns: Json
      }
      activate_confirmed_company_contact: {
        Args: { p_email: string; p_user_id: string }
        Returns: undefined
      }
      add_business_days: {
        Args: { p_days: number; p_from: string }
        Returns: string
      }
      add_email_suppression: {
        Args: { p_email: string; p_reason?: string }
        Returns: {
          created_at: string
          email: string
          reason: string
          source_event_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "email_suppressions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_tip: {
        Args: { p_method?: string; p_sale_id: string; p_tip_cents: number }
        Returns: Json
      }
      adjust_quant: {
        Args: {
          p_location_id: string
          p_lot_id?: string
          p_product_id: string
          p_qty_delta: number
          p_reason?: string
        }
        Returns: string
      }
      admin_wipe_journal: {
        Args: { p_delete_bank_events?: boolean }
        Returns: Json
      }
      advance_approval_step: {
        Args: {
          p_comment?: string
          p_decided_by?: string
          p_decided_role?: Database["public"]["Enums"]["app_role"]
          p_decision: Database["public"]["Enums"]["approval_decision_kind"]
          p_request_id: string
        }
        Returns: Json
      }
      advance_billing_date: {
        Args: { _count: number; _from: string; _interval: string }
        Returns: string
      }
      advance_contract_billing_date: {
        Args: { _base: string; _count: number; _interval: string }
        Returns: string
      }
      advance_inventory_receipt: {
        Args: { p_receipt_id: string; p_to_status: string }
        Returns: Json
      }
      advance_quote_recurrence: {
        Args: { _from: string; _interval: string }
        Returns: string
      }
      allocate_landed_cost: {
        Args: {
          p_amount_cents: number
          p_description?: string
          p_method?: string
          p_reference_id: string
          p_reference_type: string
        }
        Returns: Json
      }
      allocate_picking: {
        Args: { p_order_id: string; p_source_location_id?: string }
        Returns: Json
      }
      apply_cron_http_timeouts: {
        Args: { p_timeout_ms?: number }
        Returns: Json
      }
      apply_goods_receipt_stock: {
        Args: {
          p_location_id?: string
          p_lot_id?: string
          p_product_id: string
          p_quantity: number
        }
        Returns: string
      }
      apply_onboarding_template: {
        Args: { p_employee_id: string; p_template_id: string }
        Returns: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          items: Json
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "onboarding_checklists"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      apply_overtime_rules: {
        Args: {
          p_daily_threshold_hours?: number
          p_end_date: string
          p_start_date: string
        }
        Returns: Json
      }
      apply_pension: {
        Args: {
          p_employee_pct?: number
          p_employer_pct: number
          p_run_id: string
        }
        Returns: Json
      }
      apply_reconciliation_rules: { Args: never; Returns: Json }
      apply_return_line_stock: {
        Args: { p_direction: number; p_item_id: string }
        Returns: Json
      }
      apply_sick_pay: {
        Args: {
          p_employee_id: string
          p_run_id: string
          p_sick_days: number
          p_work_days_per_month?: number
        }
        Returns: Json
      }
      apply_stock_movement_event: {
        Args: { p_payload: Json }
        Returns: undefined
      }
      apply_tax_correction: {
        Args: {
          p_employee_id: string
          p_reason?: string
          p_run_id: string
          p_tax_delta_cents: number
        }
        Returns: Json
      }
      apply_timesheet_overtime: {
        Args: {
          p_employee_id?: string
          p_hours_per_day?: number
          p_multiplier?: number
          p_run_id: string
          p_work_days_per_month?: number
        }
        Returns: Json
      }
      approve_expense_report: { Args: { p_report_id: string }; Returns: Json }
      approve_partner_bank_account: {
        Args: { p_approve?: boolean; p_bank_account_id: string }
        Returns: Json
      }
      approve_payroll_run: { Args: { p_run_id: string }; Returns: Json }
      approve_pending_operation: { Args: { p_id: string }; Returns: Json }
      approve_procurement_suggestion: { Args: { p_id: string }; Returns: Json }
      approve_return: {
        Args: { p_notes?: string; p_return_id: string }
        Returns: Json
      }
      ar_aging_report: { Args: { p_as_of?: string }; Returns: Json }
      assert_bank_account_rules: { Args: never; Returns: undefined }
      assert_commercial_fields_inherit: { Args: never; Returns: undefined }
      assert_invoiced_customer_is_visible: { Args: never; Returns: undefined }
      assert_language_is_personal_not_commercial: {
        Args: never
        Returns: undefined
      }
      assert_ledger_rolls_up_to_company: { Args: never; Returns: undefined }
      assert_no_silently_unbillable_subscriptions: {
        Args: never
        Returns: undefined
      }
      assert_not_testbed: { Args: { p_operation: string }; Returns: undefined }
      assign_company: {
        Args: { p_company: string; p_owner: string }
        Returns: Json
      }
      assign_lead: {
        Args: { p_assignee: string; p_lead: string }
        Returns: Json
      }
      attach_expense_receipts_to_entry: {
        Args: { p_entry_id: string; p_report_id: string }
        Returns: number
      }
      attach_return_label: {
        Args: {
          p_carrier_code?: string
          p_label_url?: string
          p_return_id: string
          p_tracking_number?: string
        }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          customer_notes: string | null
          id: string
          inspected_at: string | null
          inspection_notes: string | null
          internal_notes: string | null
          order_id: string
          reason: string | null
          reason_code: string | null
          received_at: string | null
          refund_amount_cents: number | null
          refund_currency: string | null
          refund_method: string | null
          refund_processed_at: string | null
          restocking_fee_cents: number
          return_carrier_code: string | null
          return_label_url: string | null
          return_tracking_number: string | null
          rma_number: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "returns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      audit_logs_retention_status: { Args: never; Returns: Json }
      auto_allocate_vacation: {
        Args: { p_dry_run?: boolean; p_year: number }
        Returns: {
          action: string
          allocated_days: number
          carried_over_days: number
          employee_id: string
          employee_name: string
        }[]
      }
      auto_approve_vendor_invoice: {
        Args: { p_invoice_id: string }
        Returns: Json
      }
      auto_generate_purchase_orders: {
        Args: { p_dry_run?: boolean }
        Returns: {
          line_count: number
          po_id: string
          po_number: string
          status: string
          total_cents: number
          vendor_id: string
          vendor_name: string
        }[]
      }
      award_rfq: { Args: { _bid_id: string; _rfq_id: string }; Returns: string }
      backfill_commercial_fields: {
        Args: { p_dry_run?: boolean }
        Returns: Json
      }
      backfill_document_partners: {
        Args: { p_dry_run?: boolean; p_match_by_email?: boolean }
        Returns: Json
      }
      backfill_journal_partners: {
        Args: { p_dry_run?: boolean }
        Returns: Json
      }
      backfill_partner_ranks: { Args: { p_dry_run?: boolean }; Returns: Json }
      backfill_partners: { Args: { p_dry_run?: boolean }; Returns: Json }
      backfill_purchase_partners: {
        Args: { p_dry_run?: boolean }
        Returns: Json
      }
      backfill_vendor_partners: { Args: { p_dry_run?: boolean }; Returns: Json }
      batch_shipping_labels: {
        Args: {
          p_carrier_id?: string
          p_limit?: number
          p_shipment_ids?: string[]
          p_status?: string
        }
        Returns: Json
      }
      blog_author_slug: {
        Args: { _email: string; _full_name: string; _id: string }
        Returns: string
      }
      blog_post_history: {
        Args: {
          p_action: string
          p_limit?: number
          p_post_id?: string
          p_revision_id?: string
          p_slug?: string
        }
        Returns: Json
      }
      book_appointment_slot: {
        Args: {
          p_customer_email: string
          p_customer_name: string
          p_customer_phone?: string
          p_notes?: string
          p_service_id: string
          p_start_time: string
        }
        Returns: Json
      }
      book_expense_report: {
        Args: {
          p_entry_date?: string
          p_expense_account?: string
          p_liability_account?: string
          p_report_id: string
          p_vat_account?: string
        }
        Returns: Json
      }
      book_invoice_issued: {
        Args: {
          p_ar_account?: string
          p_invoice_id: string
          p_revenue_account?: string
          p_vat_account?: string
        }
        Returns: Json
      }
      book_invoice_paid: {
        Args: {
          p_ar_account?: string
          p_bank_account?: string
          p_invoice_id: string
        }
        Returns: Json
      }
      book_vendor_invoice: {
        Args: { p_entry_date?: string; p_vendor_invoice_id: string }
        Returns: Json
      }
      booked_counterparty_counts: {
        Args: never
        Returns: {
          cnt: number
          counterparty: string
        }[]
      }
      budget_vs_actual: {
        Args: { p_fiscal_year: number; p_period_month?: number }
        Returns: Json
      }
      build_or_tsquery: { Args: { query_text: string }; Returns: unknown }
      bulk_advance_approvals: {
        Args: {
          p_comment?: string
          p_decision: Database["public"]["Enums"]["approval_decision_kind"]
          p_request_ids: string[]
        }
        Returns: Json
      }
      bulk_invoice_from_timesheets: {
        Args: {
          p_due_days?: number
          p_end_date: string
          p_group_by?: string
          p_project_id: string
          p_start_date: string
        }
        Returns: {
          hours_billed: number
          invoice_id: string
          invoice_number: string
          line_count: number
          total_cents: number
        }[]
      }
      bulk_upsert_flowtable_records: {
        Args: {
          p_base?: string
          p_key_field?: string
          p_records: Json
          p_table: string
        }
        Returns: Json
      }
      bump_kb_article_feedback: {
        Args: { p_rating: string; p_slugs: string[] }
        Returns: Json
      }
      business_minutes_add: {
        Args: { p_minutes: number; p_start: string }
        Returns: string
      }
      business_minutes_between: {
        Args: { p_end: string; p_start: string }
        Returns: number
      }
      calc_shipping_rate: {
        Args: {
          p_carrier_id: string
          p_country?: string
          p_dim_divisor?: number
          p_height_cm?: number
          p_length_cm?: number
          p_weight_grams: number
          p_width_cm?: number
        }
        Returns: Json
      }
      calc_sick_pay: {
        Args: {
          p_monthly_salary_cents: number
          p_sick_days: number
          p_work_days_per_month?: number
        }
        Returns: Json
      }
      calculate_vacation_days: {
        Args: { p_employee_id: string; p_year: number }
        Returns: number
      }
      calculate_vat_report: {
        Args: { p_end_month?: number; p_start_month: number; p_year: number }
        Returns: {
          amount_cents: number
          category: string
          grid_code: string
          grid_name: string
        }[]
      }
      can_access_flowtable_base: {
        Args: { _base_id: string }
        Returns: boolean
      }
      can_access_module: {
        Args: { _module_id: string; _user_id: string }
        Returns: boolean
      }
      can_view_ticket: { Args: { _ticket_id: string }; Returns: boolean }
      cancel_manual_subscription: {
        Args: {
          _effective_date?: string
          _reason?: string
          _subscription_id: string
        }
        Returns: Json
      }
      cancel_mo: { Args: { p_mo_id: string; p_reason?: string }; Returns: Json }
      cancel_picking: {
        Args: { p_picking_order_id: string; p_reason?: string }
        Returns: Json
      }
      cancel_reservation: {
        Args: { p_reservation_id: string }
        Returns: undefined
      }
      cancel_webinar: {
        Args: { p_reason?: string; p_webinar_id: string }
        Returns: Json
      }
      capture_chat_lead:
        | {
            Args: {
              p_conversation_id?: string
              p_email: string
              p_session_id?: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_conversation_id?: string
              p_email: string
              p_name?: string
              p_session_id?: string
            }
            Returns: Json
          }
      chain_approval_satisfied: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: boolean
      }
      change_subscription: {
        Args: {
          p_generate_adjustment?: boolean
          p_new_quantity?: number
          p_new_unit_amount_cents?: number
          p_subscription_id: string
          p_tax_rate?: number
        }
        Returns: Json
      }
      check_approval_escalations: { Args: never; Returns: Json }
      check_mo_availability: { Args: { p_mo_id: string }; Returns: Json }
      check_technician_availability: {
        Args: {
          p_end: string
          p_exclude_visit_id?: string
          p_start: string
          p_technician_id: string
        }
        Returns: Json
      }
      checkout_objective: {
        Args: { p_locked_by?: string; p_objective_id: string }
        Returns: boolean
      }
      claim_skill_approval: {
        Args: {
          p_activity_id?: string
          p_args?: Json
          p_executor?: string
          p_request_id?: string
          p_skill_name: string
        }
        Returns: Json
      }
      claim_due_tasks: {
        Args: { p_lease_seconds?: number; p_limit?: number }
        Returns: {
          attempts: number
          completed_at: string | null
          created_at: string
          created_by: string
          due_at: string
          id: string
          last_error: string | null
          leased_until: string | null
          max_attempts: number
          outcome: string | null
          priority: number
          reason: string
          session_id: string | null
          skill_arguments: Json
          skill_name: string
          status: string
          subject_id: string | null
          subject_type: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "agent_tasks"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      clock_in: {
        Args: { p_employee_id?: string }
        Returns: {
          break_minutes: number
          clock_in: string
          clock_out: string | null
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          source: string
          total_minutes: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "attendance_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clock_out: {
        Args: {
          p_break_minutes?: number
          p_employee_id?: string
          p_notes?: string
        }
        Returns: {
          break_minutes: number
          clock_in: string
          clock_out: string | null
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          source: string
          total_minutes: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "attendance_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      close_accounting_period: {
        Args: { p_month: number; p_notes?: string; p_year: number }
        Returns: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          entry_count: number | null
          fiscal_year: number
          id: string
          notes: string | null
          period_month: number
          reopened_at: string | null
          reopened_by: string | null
          status: Database["public"]["Enums"]["accounting_period_status"]
          total_credit_cents: number | null
          total_debit_cents: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "accounting_periods"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      close_pos_session: {
        Args: { p_closing_cash_cents: number; p_session_id: string }
        Returns: Json
      }
      close_pos_session_v2: {
        Args: {
          p_closing_cash_cents: number
          p_notes?: string
          p_session_id: string
        }
        Returns: Json
      }
      complete_document_signature: {
        Args: {
          _ip?: string
          _signature_data: string
          _signature_type: string
          _token: string
          _ua?: string
        }
        Returns: Json
      }
      complete_inventory_transfer: {
        Args: { p_transfer_id: string }
        Returns: Json
      }
      complete_migration_run: {
        Args: { p_error_message?: string; p_run_id: string; p_status: string }
        Returns: undefined
      }
      complete_mo: {
        Args: { p_actual_qty?: number; p_mo_id: string }
        Returns: Json
      }
      complete_service_order: {
        Args: { _completion_notes?: string; _order_id: string }
        Returns: {
          assigned_to: string | null
          completed_at: string | null
          contract_id: string | null
          created_at: string
          created_by: string | null
          currency: string | null
          customer_email: string | null
          customer_name: string
          customer_phone: string | null
          deal_id: string | null
          description: string | null
          first_response_at: string | null
          id: string
          invoice_id: string | null
          metadata: Json | null
          next_occurrence_at: string | null
          notes: string | null
          order_number: string | null
          parent_order_id: string | null
          partner_id: string | null
          priority: string
          project_id: string | null
          recurrence_rule: string | null
          recurrence_until: string | null
          requested_date: string | null
          scheduled_end: string | null
          scheduled_start: string | null
          service_address: string | null
          sla_resolution_due: string | null
          sla_response_due: string | null
          status: string
          title: string
          total_amount: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "service_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_task: {
        Args: { p_outcome?: string; p_task_id: string }
        Returns: Json
      }
      complete_webinar: {
        Args: { p_recording_url?: string; p_webinar_id: string }
        Returns: Json
      }
      compute_monthly_depreciation:
        | {
            Args: {
              p_asset: Database["public"]["Tables"]["fixed_assets"]["Row"]
            }
            Returns: number
          }
        | {
            Args: {
              p_asset: Database["public"]["Tables"]["fixed_assets"]["Row"]
              p_period_date: string
            }
            Returns: number
          }
      confirm_mo: { Args: { p_mo_id: string }; Returns: Json }
      confirm_newsletter_subscription: {
        Args: { p_token: string }
        Returns: boolean
      }
      confirm_pick: {
        Args: { p_line_id: string; p_lot_id?: string; p_qty_picked: number }
        Returns: Json
      }
      consolidation_report: {
        Args: { p_as_of?: string; p_presentation_currency?: string }
        Returns: Json
      }
      consultant_utilization_report: {
        Args: { p_consultant_id?: string; p_from?: string; p_to?: string }
        Returns: Json
      }
      consume_order_stock: { Args: { p_order_id: string }; Returns: Json }
      consume_reservation: {
        Args: {
          p_move_stock?: boolean
          p_reservation_id: string
          p_to_location_code?: string
        }
        Returns: string
      }
      consume_stock_fefo: {
        Args: {
          p_location_id: string
          p_lot_id?: string
          p_product_id: string
          p_qty: number
        }
        Returns: Json
      }
      convert_amount_to_base: {
        Args: {
          p_amount_cents: number
          p_from_currency: string
          p_to_currency?: string
        }
        Returns: number
      }
      convert_trial_to_active: {
        Args: { _subscription_id: string }
        Returns: Json
      }
      convert_uom: {
        Args: { p_from_uom: string; p_qty: number; p_to_uom: string }
        Returns: number
      }
      create_agent_document: {
        Args: {
          p_category?: string
          p_content_md?: string
          p_description?: string
          p_extraction_error?: string
          p_extraction_status?: string
          p_file_name: string
          p_file_size_bytes?: number
          p_file_type?: string
          p_file_url?: string
          p_peer_name: string
          p_tags?: string[]
          p_title: string
          p_uploaded_by: string
        }
        Returns: string
      }
      create_bom: {
        Args: {
          p_activate?: boolean
          p_lines: Json
          p_product_id: string
          p_quantity_produced?: number
          p_routing_notes?: string
          p_version?: string
        }
        Returns: Json
      }
      contract_draft_asks: {
        Args: {
          p_company_id?: string
          p_counterparty_name?: string
          p_quote_id?: string
          p_template_id: string
        }
        Returns: Json
      }
      deal_trail: { Args: { p_deal_id: string }; Returns: Json }
      claim_contract_invoice_reminders: { Args: { p_dry_run?: boolean; p_limit?: number }; Returns: Json }
      create_contract_from_template: {
        Args: {
          p_counterparty_email?: string
          p_counterparty_name: string
          p_overrides?: Json
          p_template_id: string
        }
        Returns: {
          contract_id: string
          status: Database["public"]["Enums"]["contract_status"]
          title: string
        }[]
      }
      create_cowork_document: {
        Args: {
          p_category?: string
          p_description?: string
          p_file_name: string
          p_file_size_bytes?: number
          p_file_type?: string
          p_file_url: string
          p_tags?: string[]
          p_title: string
        }
        Returns: string
      }
      create_credit_note: {
        Args: {
          p_amount_cents?: number
          p_invoice_id: string
          p_reason?: string
        }
        Returns: Json
      }
      create_deal_from_template: {
        Args: {
          p_expected_close?: string
          p_lead_id: string
          p_override_currency?: string
          p_override_value_cents?: number
          p_template_id: string
        }
        Returns: string
      }
      create_manual_subscription: {
        Args: {
          _auto_finalize?: boolean
          _billing_contact_email?: string
          _billing_interval?: string
          _billing_interval_count?: number
          _commitment_months?: number
          _currency?: string
          _customer_email: string
          _customer_name: string
          _payment_terms?: string
          _plan_id?: string
          _po_number?: string
          _product_id?: string
          _product_name?: string
          _quantity?: number
          _start_date?: string
          _trial_days?: number
          _unit_amount_cents?: number
        }
        Returns: Json
      }
      create_partial_match_with_variance: {
        Args: {
          p_bank_gl_account?: string
          p_bank_transaction_id: string
          p_entity_id: string
          p_entity_type: string
          p_match_cents: number
          p_notes?: string
          p_variance_account_code?: string
          p_variance_account_name?: string
          p_variance_cents?: number
        }
        Returns: Json
      }
      create_payroll_run: { Args: { p_period_date: string }; Returns: Json }
      create_return_label: {
        Args: {
          p_carrier_id?: string
          p_order_id?: string
          p_reason?: string
          p_shipment_id?: string
          p_weight_grams?: number
        }
        Returns: Json
      }
      create_rtv: {
        Args: {
          p_expected_credit_cents?: number
          p_items?: Json
          p_notes?: string
          p_rma_id: string
          p_vendor_id?: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          credit_memo_id: string | null
          credited_at: string | null
          expected_credit_cents: number
          id: string
          items: Json
          notes: string | null
          partner_id: string | null
          rma_id: string
          rtv_number: string
          sent_at: string | null
          status: string
          updated_at: string
          vendor_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "return_to_vendor"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_subscription_from_contract: {
        Args: { p_contract_id: string }
        Returns: string
      }
      create_ticket_from_portal: {
        Args: {
          p_description: string
          p_priority?: Database["public"]["Enums"]["ticket_priority"]
          p_subject: string
          p_subscription_id?: string
        }
        Returns: {
          ticket_id: string
          ticket_no: string
        }[]
      }
      answer_webmeet_knock: {
        Args: { p_admit: boolean; p_knock_id: string }
        Returns: Json
      }
      create_webmeet_room: {
        Args: {
          p_expires_in_minutes?: number
          p_host_user_id?: string
          p_max_participants?: number
          p_name?: string
          p_password?: string
          p_waiting_room?: boolean
        }
        Returns: Json
      }
      crm_followup_report: { Args: { p_stale_days?: number }; Returns: Json }
      cron_health_report: { Args: never; Returns: Json }
      current_employee_id: { Args: never; Returns: string }
      current_user_company_ids: { Args: never; Returns: string[] }
      default_internal_location: { Args: never; Returns: string }
      delete_email_template: { Args: { p_name: string }; Returns: boolean }
      demo_cycle_cron_status: { Args: never; Returns: Json }
      demo_seedable_modules: { Args: never; Returns: string[] }
      detach_user_references: { Args: { p_user_id: string }; Returns: Json }
      disable_demo_cycle_cron: { Args: never; Returns: Json }
      dispatch_automation_event: {
        Args: {
          entity_id?: string
          entity_type?: string
          event_name: string
          payload: Json
          signal_name: string
        }
        Returns: undefined
      }
      dispose_fixed_asset: {
        Args: {
          p_asset_id: string
          p_disposal_date?: string
          p_gain_account?: string
          p_loss_account?: string
          p_proceeds_account?: string
          p_sale_amount_cents?: number
        }
        Returns: Json
      }
      emit_platform_event: {
        Args: { _event_name: string; _payload?: Json; _source?: string }
        Returns: string
      }
      enable_demo_cycle_cron: {
        Args: { p_anon_key: string; p_function_url: string }
        Returns: Json
      }
      end_webmeet_room: { Args: { p_room_id: string }; Returns: Json }
      enqueue_contract_billing_tasks: {
        Args: { p_horizon_days?: number }
        Returns: Json
      }
      enqueue_subscription_billing_tasks: {
        Args: { p_horizon_days?: number }
        Returns: Json
      }
      enqueue_task: {
        Args: {
          p_created_by?: string
          p_due_at?: string
          p_max_attempts?: number
          p_priority?: number
          p_reason: string
          p_skill_arguments?: Json
          p_skill_name: string
          p_subject_id?: string
          p_subject_type?: string
        }
        Returns: Json
      }
      ensure_lead_partner: { Args: { p_lead_id: string }; Returns: Json }
      ensure_modules_settings: { Args: { p_defaults: Json }; Returns: Json }
      ensure_partner_address: {
        Args: {
          p_city?: string
          p_country_code?: string
          p_name?: string
          p_parent_id: string
          p_phone?: string
          p_postal_code?: string
          p_street?: string
          p_street2?: string
          p_type: string
        }
        Returns: string
      }
      ensure_platform_secret: {
        Args: { p_name: string; p_value: string }
        Returns: Json
      }
      estimate_delivery_date: {
        Args: { p_carrier_id: string; p_ship_date?: string }
        Returns: Json
      }
      evaluate_approval_required: {
        Args: {
          p_amount_cents?: number
          p_currency?: string
          p_entity_type: string
        }
        Returns: {
          required_role: Database["public"]["Enums"]["app_role"]
          rule_id: string
          rule_name: string
        }[]
      }
      evaluate_expense_policy: {
        Args: {
          p_amount_cents: number
          p_category: string
          p_has_receipt?: boolean
        }
        Returns: Json
      }
      explain_voucher_gap: {
        Args: { p_series: string; p_voucher_number: number; p_year: number }
        Returns: Json
      }
      export_calendar_ics: {
        Args: { p_from?: string; p_include_private?: boolean; p_to?: string }
        Returns: string
      }
      export_survey_responses: {
        Args: { p_campaign_id?: string; p_category?: string; p_since?: string }
        Returns: Json
      }
      extract_email_address: { Args: { raw: string }; Returns: string }
      fail_task: {
        Args: {
          p_error: string
          p_retry_in_seconds?: number
          p_task_id: string
        }
        Returns: Json
      }
      fefo_suggest_lot: {
        Args: { p_location_id?: string; p_product_id: string }
        Returns: {
          expiry_date: string
          lot_id: string
          lot_number: string
          on_hand_qty: number
        }[]
      }
      customer_field_defs: {
        Args: { p_lang?: string }
        Returns: Json
      }
      find_duplicate_companies: {
        Args: { p_limit?: number; p_threshold?: number }
        Returns: Json
      }
      find_duplicate_leads: {
        Args: { p_limit?: number; p_threshold?: number }
        Returns: Json
      }
      find_media_usage: {
        Args: { p_needle: string }
        Returns: {
          slug: string
          source_id: string
          source_type: string
          title: string
        }[]
      }
      find_or_create_partner_by_email: {
        Args: {
          p_as_customer?: boolean
          p_company_id?: string
          p_email: string
          p_name?: string
        }
        Returns: string
      }
      find_unreferenced_provider_subscriptions: { Args: never; Returns: Json }
      flag_at_risk_subscriptions: { Args: never; Returns: Json }
      flowpilot_approved_pending: {
        Args: { p_window_hours?: number }
        Returns: {
          activity_id: string
          approval_request_id: string
          approved_at: string
          created_at: string
          input: Json
          pending_operation_id: string
          skill_id: string
          skill_name: string
        }[]
      }
      fulfill_order_line: {
        Args: { p_line_id: string; p_qty?: number }
        Returns: Json
      }
      fw_consent_state: {
        Args: { p_email: string; p_type: string }
        Returns: string
      }
      fw_edge_credentials: {
        Args: never
        Returns: {
          base_url: string
          token: string
        }[]
      }
      fw_experiment_variant_for: {
        Args: { p_experiment_id: string; p_split: number; p_visitor_id: string }
        Returns: string
      }
      fw_normalize_path: { Args: { p: string }; Returns: string }
      fx_rate_at: {
        Args: { p_at?: string; p_from: string; p_to: string }
        Returns: number
      }
      gen_webmeet_slug: { Args: never; Returns: string }
      generate_agi: { Args: { p_period?: string }; Returns: Json }
      generate_contract_invoice: {
        Args: { _contract_id: string }
        Returns: Json
      }
      generate_mo_work_orders: { Args: { p_mo_id: string }; Returns: Json }
      generate_monthly_expense_report: {
        Args: { p_period?: string; p_user_id?: string }
        Returns: Json
      }
      generate_payroll_export: {
        Args: { p_month: number; p_year: number }
        Returns: string
      }
      generate_pos_receipt_number: { Args: never; Returns: string }
      generate_rma_number: { Args: never; Returns: string }
      generate_subscription_invoice: {
        Args: {
          _due_in_days?: number
          _subscription_id: string
          _tax_rate?: number
        }
        Returns: Json
      }
      get_bootstrap_health: {
        Args: { _module_id: string }
        Returns: {
          failure_streak: number
          is_degraded: boolean
          last_hash: string
          last_run_at: string
          last_status: string
        }[]
      }
      get_contract_certificate: { Args: { p_token: string }; Returns: Json }
      get_conversation_token_estimate: {
        Args: { p_conversation_id: string }
        Returns: number
      }
      get_depreciation_schedule: {
        Args: { p_asset_id?: string; p_months?: number }
        Returns: Json
      }
      get_employee_leave_balances: {
        Args: { p_employee_id: string; p_year?: number }
        Returns: {
          allocated_days: number
          carried_over_days: number
          leave_type: string
          pending_days: number
          remaining_days: number
          used_days: number
          year: number
        }[]
      }
      get_exchange_rate: {
        Args: { p_base: string; p_date?: string; p_quote: string }
        Returns: number
      }
      get_expense_rate: {
        Args: { p_code: string; p_date?: string }
        Returns: {
          account_code: string | null
          active: boolean
          code: string
          created_at: string
          currency: string
          id: string
          kind: string
          label: string
          notes: string | null
          rate_cents: number
          unit: string
          updated_at: string
          valid_from: string
        }
        SetofOptions: {
          from: "*"
          to: "expense_rate_tables"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_experiment_variant: {
        Args: { p_slug: string; p_visitor_id: string }
        Returns: Json
      }
      get_invoice_by_token: {
        Args: { p_token: string }
        Returns: {
          currency: string
          customer_name: string
          due_date: string
          id: string
          invoice_number: string
          invoice_type: string
          issue_date: string
          line_items: Json
          notes: string
          paid_amount_cents: number
          paid_at: string
          payment_terms: string
          status: string
          subtotal_cents: number
          tax_cents: number
          tax_rate: number
          total_cents: number
          viewed_at: string
        }[]
      }
      get_leave_balance: {
        Args: { p_employee_id: string; p_leave_type: string; p_year?: number }
        Returns: {
          allocated_days: number
          carried_over_days: number
          employee_id: string
          leave_type: string
          pending_days: number
          remaining_days: number
          used_days: number
          year: number
        }[]
      }
      get_order_status: {
        Args: { p_email?: string; p_id: string }
        Returns: Json
      }
      blog_posts_in_language: {
        Args: { p_lang: string }
        Returns: Database["public"]["Tables"]["blog_posts"]["Row"][]
        SetofOptions: {
          from: "*"
          to: "blog_posts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_page_translations: { Args: { p_slug: string }; Returns: Json }
      get_payslip: {
        Args: { p_employee_id?: string; p_run_id?: string }
        Returns: Json
      }
      get_pricelist_history: {
        Args: { p_limit?: number; p_pricelist_id?: string }
        Returns: Json
      }
      get_project_schedule: { Args: { p_project_id: string }; Returns: Json }
      get_public_contract: {
        Args: { p_token: string }
        Returns: {
          appendices: Json
          body_markdown: string
          counterparty_email: string
          counterparty_name: string
          currency: string
          end_date: string
          id: string
          language: string
          signed_at: string
          start_date: string
          status: Database["public"]["Enums"]["contract_status"]
          title: string
          value_cents: number
          version: number
        }[]
      }
      get_public_quote: { Args: { p_token: string }; Returns: Json }
      get_public_terms: {
        Args: never
        Returns: {
          body_markdown: string
          contract_type: Database["public"]["Enums"]["contract_type"]
          description: string
          id: string
          language: string
          name: string
          updated_at: string
        }[]
      }
      get_public_tracking_config: { Args: never; Returns: Json }
      get_quote_certificate: { Args: { p_token: string }; Returns: Json }
      get_quote_payment_status: { Args: { p_token: string }; Returns: Json }
      get_recent_migrations: {
        Args: { p_limit?: number }
        Returns: {
          name: string
          version: string
        }[]
      }
      get_support_agent_user_id: {
        Args: { p_agent_id: string }
        Returns: string
      }
      get_survey_analytics: { Args: { p_campaign_id?: string }; Returns: Json }
      get_survey_by_token: { Args: { _token: string }; Returns: Json }
      get_team_member_ids: {
        Args: { _manager_user_id: string }
        Returns: {
          employee_id: string
        }[]
      }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      global_search: {
        Args: { result_limit?: number; search_query: string }
        Returns: {
          entity_id: string
          entity_type: string
          rank: number
          subtitle: string
          title: string
          url: string
        }[]
      }
      grni_reconciliation: { Args: never; Returns: Json }
      handbook_chapter_history: {
        Args: {
          p_action: string
          p_chapter_id?: string
          p_limit?: number
          p_revision_id?: string
          p_slug?: string
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hire_application: {
        Args: {
          p_application_id: string
          p_contract_template_id?: string
          p_department?: string
          p_manager_id?: string
          p_monthly_salary_cents?: number
          p_onboarding_template_id?: string
          p_start_date?: string
        }
        Returns: {
          application_id: string
          contract_status: string
          employee_id: string
          employment_contract_id: string
          onboarding_checklist_id: string
        }[]
      }
      hire_candidate_from_application: {
        Args: {
          p_application_id: string
          p_department?: string
          p_employment_type?: string
          p_start_date?: string
        }
        Returns: Json
      }
      import_accounting_standard: {
        Args: {
          p_accounts?: Json
          p_label?: string
          p_locale?: string
          p_replace?: boolean
          p_roles?: Json
          p_source_sha256?: string
          p_source_url?: string
        }
        Returns: Json
      }
      import_csv_to_flowtable: {
        Args: {
          p_base?: string
          p_csv: string
          p_delimiter?: string
          p_key_field?: string
          p_table: string
        }
        Returns: Json
      }
      import_exchange_rates: {
        Args: { p_rates: Json; p_source?: string }
        Returns: Json
      }
      increment_template_usage: {
        Args: { p_template_id: string }
        Returns: undefined
      }
      ingest_form_lead: {
        Args: {
          p_company?: string
          p_email: string
          p_first_utm_campaign?: string
          p_first_utm_medium?: string
          p_first_utm_source?: string
          p_form_data?: Json
          p_form_name?: string
          p_last_utm_campaign?: string
          p_last_utm_medium?: string
          p_last_utm_source?: string
          p_name?: string
          p_page_id?: string
          p_phone?: string
          p_source_id?: string
          p_submission_id?: string
          p_visitor_id?: string
        }
        Returns: undefined
      }
      ingest_webinar_lead: {
        Args: {
          p_email: string
          p_name?: string
          p_phone?: string
          p_visitor_id?: string
          p_webinar_id?: string
        }
        Returns: string
      }
      inspect_return: {
        Args: {
          p_notes?: string
          p_restocking_fee_cents?: number
          p_return_id: string
        }
        Returns: Json
      }
      instance_sync_status: { Args: never; Returns: Json }
      inventory_gl_reconciliation: { Args: never; Returns: Json }
      inventory_valuation_report: { Args: { p_limit?: number }; Returns: Json }
      invoice_outstanding: { Args: { p_invoice_id: string }; Returns: number }
      is_manager_of: {
        Args: { _employee_id: string; _manager_user_id: string }
        Returns: boolean
      }
      is_period_closed: { Args: { p_date: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      is_testbed: { Args: never; Returns: boolean }
      kb_article_history: {
        Args: {
          p_action: string
          p_article_id?: string
          p_limit?: number
          p_revision_id?: string
          p_slug?: string
        }
        Returns: Json
      }
      kb_feedback_report: {
        Args: { p_action?: string; p_limit?: number; p_slug?: string }
        Returns: Json
      }
      link_employee_to_auth_user: {
        Args: { p_employee_id: string }
        Returns: string
      }
      link_service_order: {
        Args: {
          p_contract_id?: string
          p_deal_id?: string
          p_order_id: string
          p_project_id?: string
          p_unlink?: string
        }
        Returns: Json
      }
      lint_get_not_null_columns: {
        Args: never
        Returns: {
          column_name: string
          table_name: string
        }[]
      }
      lint_get_rpc_signatures: {
        Args: never
        Returns: {
          args: string[]
          proname: string
        }[]
      }
      list_expiring_lots: {
        Args: { p_within_days?: number }
        Returns: {
          days_until_expiry: number | null
          expiry_date: string | null
          lot_id: string | null
          lot_number: string | null
          on_hand_qty: number | null
          product_id: string | null
          product_name: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "v_expiring_lots"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_fiscal_years: { Args: never; Returns: Json }
      list_flowtable_tables: {
        Args: { p_base_id?: string; p_base_slug?: string }
        Returns: Json
      }
      list_payroll_lines: { Args: { p_run_id: string }; Returns: Json }
      list_payroll_runs: { Args: { p_limit?: number }; Returns: Json }
      list_quote_revisions: { Args: { p_quote_id: string }; Returns: Json }
      list_reorder_candidates: {
        Args: { p_threshold_override?: number }
        Returns: {
          estimated_cost_cents: number
          incoming_qty: number
          lead_time_days: number
          min_order_quantity: number
          product_id: string
          product_name: string
          quantity_on_hand: number
          reorder_point: number
          reorder_quantity: number
          reserved_qty: number
          unit_price_cents: number
          vendor_id: string
          vendor_name: string
          vendor_source: string
          virtual_qty: number
        }[]
      }
      list_shipping_options: {
        Args: {
          p_country?: string
          p_currency?: string
          p_weight_grams: number
        }
        Returns: Json
      }
      list_voucher_gaps: {
        Args: { p_series?: string; p_year?: number }
        Returns: {
          expected_number: number
          fiscal_year: number
          gap_size: number
          last_seen_date: string
          next_existing_number: number
          series: string
        }[]
      }
      list_webmeet_rooms: {
        Args: { p_active_only?: boolean; p_limit?: number }
        Returns: Json
      }
      lock_accounting_period: {
        Args: { p_month: number; p_year: number }
        Returns: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          entry_count: number | null
          fiscal_year: number
          id: string
          notes: string | null
          period_month: number
          reopened_at: string | null
          reopened_by: string | null
          status: Database["public"]["Enums"]["accounting_period_status"]
          total_credit_cents: number | null
          total_debit_cents: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "accounting_periods"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      lock_payroll_export: {
        Args: { p_export_id: string }
        Returns: {
          created_at: string
          csv_content: string | null
          currency: string
          format: string
          generated_at: string | null
          generated_by: string | null
          id: string
          locked_at: string | null
          notes: string | null
          paxml_content: string | null
          period_month: number
          period_year: number
          status: string
          total_employees: number
          total_expense_cents: number
          total_leave_days: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "payroll_exports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      lock_timesheet_period: {
        Args: {
          p_fiscal_year: number
          p_notes?: string
          p_period_month: number
        }
        Returns: Json
      }
      log_ai_usage: {
        Args: {
          p_completion_tokens?: number
          p_conversation_id?: string
          p_error?: string
          p_latency_ms?: number
          p_metadata?: Json
          p_model?: string
          p_prompt_tokens?: number
          p_provider?: string
          p_request_id?: string
          p_source: string
          p_status?: string
          p_total_tokens?: number
          p_user_id?: string
        }
        Returns: string
      }
      log_cache_invalidation: {
        Args: { p_all?: boolean; p_slug?: string }
        Returns: Json
      }
      log_contract_invoice_reminder: {
        Args: {
          _invoice_id: string
          _metadata?: Json
          _offset_days: number
          _recipient?: string
          _triggered_by?: string
        }
        Returns: Json
      }
      log_indirect_time: {
        Args: {
          p_category: string
          p_description?: string
          p_employee_id?: string
          p_entry_date: string
          p_hours: number
          p_user_id?: string
        }
        Returns: Json
      }
      log_migration_run: {
        Args: {
          p_metadata?: Json
          p_migration_name: string
          p_source?: string
          p_sql_text: string
          p_triggered_by_label?: string
        }
        Returns: string
      }
      lookup_order_tracking: {
        Args: { p_email: string; p_order_id: string }
        Returns: Json
      }
      loyalty_tier_for: { Args: { p_lifetime: number }; Returns: string }
      manage_account_roles: {
        Args: {
          p_account_code?: string
          p_accounts?: Json
          p_action?: string
          p_locale?: string
          p_reason?: string
          p_role?: string
        }
        Returns: Json
      }
      manage_account_tax_boxes: {
        Args: {
          p_account_code?: string
          p_action?: string
          p_box_code?: string
          p_locale?: string
        }
        Returns: Json
      }
      manage_approval_chain: {
        Args: {
          p_action: string
          p_chain_id?: string
          p_entity_type?: string
          p_group_id?: string
          p_name?: string
          p_steps?: Json
          p_user_ids?: string[]
        }
        Returns: Json
      }
      manage_approval_delegation: {
        Args: {
          p_action: string
          p_delegation_id?: string
          p_ends_at?: string
          p_from_user?: string
          p_to_user?: string
        }
        Returns: Json
      }
      manage_benefits: {
        Args: {
          p_action: string
          p_benefit_type?: string
          p_description?: string
          p_employee_cost_cents?: number
          p_employee_id?: string
          p_employer_cost_cents?: number
          p_end_date?: string
          p_is_active?: boolean
          p_name?: string
          p_notes?: string
          p_plan_id?: string
          p_provider?: string
          p_start_date?: string
        }
        Returns: Json
      }
      manage_budget: {
        Args: {
          p_account_code?: string
          p_action: string
          p_amount_cents?: number
          p_budget_id?: string
          p_currency?: string
          p_fiscal_year?: number
          p_notes?: string
          p_period_month?: number
        }
        Returns: Json
      }
      manage_business_hours: {
        Args: {
          p_action: string
          p_close_time?: string
          p_holiday?: string
          p_holiday_name?: string
          p_is_open?: boolean
          p_open_time?: string
          p_weekday?: number
        }
        Returns: Json
      }
      manage_calendar_event: {
        Args: {
          p_action: string
          p_all_day?: boolean
          p_attendees?: Json
          p_description?: string
          p_ends_at?: string
          p_event_id?: string
          p_from?: string
          p_location?: string
          p_reminder_minutes?: number
          p_starts_at?: string
          p_title?: string
          p_to?: string
          p_visibility?: string
        }
        Returns: Json
      }
      manage_candidate_assessment: {
        Args: {
          p_action: string
          p_application_id?: string
          p_assessment_id?: string
          p_due_date?: string
          p_kind?: string
          p_max_score?: number
          p_name?: string
          p_notes?: string
          p_passed?: boolean
          p_provider?: string
          p_score?: number
          p_url?: string
        }
        Returns: Json
      }
      manage_canned_response: {
        Args: {
          p_action: string
          p_body_md?: string
          p_category?: string
          p_id?: string
          p_is_active?: boolean
          p_limit?: number
          p_shortcut?: string
          p_title?: string
        }
        Returns: Json
      }
      manage_carrier_pickup: {
        Args: {
          p_action: string
          p_address?: string
          p_carrier_id?: string
          p_confirmation_ref?: string
          p_contact_name?: string
          p_contact_phone?: string
          p_instructions?: string
          p_pickup_date?: string
          p_pickup_id?: string
          p_shipment_ids?: string[]
          p_status?: string
          p_window_end?: string
          p_window_start?: string
        }
        Returns: Json
      }
      manage_consent: {
        Args: {
          p_action: string
          p_consent_type?: string
          p_email?: string
          p_limit?: number
          p_note?: string
          p_source?: string
        }
        Returns: Json
      }
      manage_consultant_assignment: {
        Args: {
          p_action: string
          p_allocation_pct?: number
          p_assignment_id?: string
          p_client_name?: string
          p_company_id?: string
          p_consultant_id?: string
          p_contract_id?: string
          p_currency?: string
          p_end_date?: string
          p_hourly_rate_cents?: number
          p_notes?: string
          p_project_id?: string
          p_role_title?: string
          p_sow_url?: string
          p_start_date?: string
          p_status?: string
        }
        Returns: Json
      }
      manage_consultant_rates: {
        Args: {
          p_action: string
          p_consultant_id?: string
          p_currency?: string
          p_hourly_rate_cents?: number
          p_level?: string
          p_skill?: string
        }
        Returns: Json
      }
      manage_contract_appendix: {
        Args: {
          p_action: string
          p_appendix_id?: string
          p_body_markdown?: string
          p_contract_id?: string
          p_file_name?: string
          p_file_type?: string
          p_file_url?: string
          p_label?: string
          p_sort_order?: number
          p_template?: string
          p_title?: string
        }
        Returns: Json
      }
      manage_contract_obligation: {
        Args: {
          p_action: string
          p_contract_id?: string
          p_description?: string
          p_due_date?: string
          p_notes?: string
          p_obligation_id?: string
          p_responsible?: string
          p_status?: string
        }
        Returns: Json
      }
      manage_contract_template: {
        Args: {
          p_action: string
          p_attached_templates?: string[]
          p_body_markdown?: string
          p_contract_type?: string
          p_currency?: string
          p_description?: string
          p_is_active?: boolean
          p_is_default?: boolean
          p_is_public?: boolean
          p_language?: string
          p_name?: string
          p_renewal_notice_days?: number
          p_renewal_type?: string
          p_template?: string
          p_value_cents?: number
        }
        Returns: Json
      }
      manage_disciplinary: {
        Args: {
          p_action: string
          p_action_type?: string
          p_description?: string
          p_employee_id?: string
          p_follow_up_date?: string
          p_limit?: number
          p_reason?: string
          p_record_id?: string
          p_resolution?: string
          p_severity?: number
        }
        Returns: Json
      }
      manage_discount_code: {
        Args: {
          p_action: string
          p_active?: boolean
          p_code?: string
          p_code_id?: string
          p_currency?: string
          p_max_uses?: number
          p_min_order_cents?: number
          p_type?: string
          p_valid_from?: string
          p_valid_until?: string
          p_value?: number
        }
        Returns: Json
      }
      manage_docs_page: {
        Args: {
          p_action: string
          p_category?: string
          p_content?: string
          p_editor?: string
          p_frontmatter?: Json
          p_id?: string
          p_is_published?: boolean
          p_slug?: string
          p_title?: string
          p_version_no?: number
        }
        Returns: Json
      }
      manage_document_share_link: {
        Args: {
          p_action: string
          p_document_id?: string
          p_expires_at?: string
          p_link_id?: string
          p_permissions?: string
        }
        Returns: Json
      }
      manage_email_template: {
        Args: {
          p_action: string
          p_active?: boolean
          p_category?: string
          p_html?: string
          p_name?: string
          p_subject?: string
          p_template_id?: string
          p_text?: string
          p_variables?: Json
        }
        Returns: Json
      }
      manage_equipment: {
        Args: {
          p_action: string
          p_category?: string
          p_equipment_id?: string
          p_location?: string
          p_name?: string
          p_notes?: string
          p_serial_number?: string
          p_status?: string
        }
        Returns: Json
      }
      manage_expense_policy: {
        Args: {
          p_action: string
          p_category?: string
          p_max_amount_cents?: number
          p_policy_id?: string
          p_requires_approval_over_cents?: number
          p_requires_receipt?: boolean
        }
        Returns: Json
      }
      manage_flowtable_base: {
        Args: {
          p_action: string
          p_base?: string
          p_color?: string
          p_description?: string
          p_icon?: string
          p_name?: string
          p_slug?: string
        }
        Returns: Json
      }
      manage_fx_forward: {
        Args: {
          p_action: string
          p_amount_cents?: number
          p_base_currency?: string
          p_contract_id?: string
          p_contract_ref?: string
          p_counterparty?: string
          p_direction?: string
          p_forward_rate?: number
          p_notes?: string
          p_quote_currency?: string
          p_settled_rate?: number
          p_value_date?: string
        }
        Returns: Json
      }
      manage_gift_card: {
        Args: {
          p_action: string
          p_amount_cents?: number
          p_code?: string
          p_currency?: string
        }
        Returns: Json
      }
      manage_inventory_count: {
        Args: {
          p_action: string
          p_count_id?: string
          p_counted_qty?: number
          p_line_id?: string
          p_location_id?: string
          p_lot_id?: string
          p_notes?: string
          p_product_id?: string
        }
        Returns: Json
      }
      manage_job_offer: {
        Args: {
          p_action: string
          p_application_id?: string
          p_body_markdown?: string
          p_currency?: string
          p_expires_at?: string
          p_notes?: string
          p_offer_id?: string
          p_salary_cents?: number
          p_start_date?: string
          p_status?: string
          p_template_id?: string
        }
        Returns: Json
      }
      manage_journal_entry_document: {
        Args: {
          p_action?: string
          p_attachment_id?: string
          p_document_id?: string
          p_entry_id?: string
          p_file_name?: string
          p_file_url?: string
          p_kind?: string
          p_label?: string
        }
        Returns: Json
      }
      manage_loyalty: {
        Args: {
          p_action: string
          p_customer_email?: string
          p_customer_name?: string
          p_note?: string
          p_points?: number
          p_sale_id?: string
        }
        Returns: Json
      }
      manage_maintenance_request: {
        Args: {
          p_action: string
          p_description?: string
          p_due_date?: string
          p_duration_minutes?: number
          p_equipment_id?: string
          p_kind?: string
          p_priority?: string
          p_request_id?: string
          p_status?: string
          p_title?: string
        }
        Returns: Json
      }
      manage_page_experiment: {
        Args: {
          p_action: string
          p_experiment_id?: string
          p_goal?: string
          p_name?: string
          p_page_slug?: string
          p_traffic_split?: number
          p_variant_slug?: string
          p_winner?: string
        }
        Returns: Json
      }
      manage_page_translation: {
        Args: {
          p_action: string
          p_locale?: string
          p_slug?: string
          p_target_slug?: string
          p_title?: string
        }
        Returns: Json
      }
      manage_payroll_country: {
        Args: {
          p_action: string
          p_country_code?: string
          p_currency?: string
          p_default_tax_pct?: number
          p_employee_id?: string
          p_employer_social_pct?: number
          p_name?: string
          p_notes?: string
        }
        Returns: Json
      }
      manage_pipeline_stage: {
        Args: {
          p_action: string
          p_entity_type?: string
          p_fold?: boolean
          p_is_lost?: boolean
          p_is_won?: boolean
          p_key?: string
          p_name?: string
          p_probability?: number
          p_sort_order?: number
          p_stage_id?: string
        }
        Returns: Json
      }
      manage_pos_table: {
        Args: {
          p_action: string
          p_area?: string
          p_name?: string
          p_register_id?: string
          p_sale_id?: string
          p_seats?: number
          p_status?: string
          p_table_id?: string
        }
        Returns: Json
      }
      manage_product_variant: {
        Args: {
          p_action: string
          p_attribute_value_ids?: string[]
          p_attributes?: Json
          p_barcode?: string
          p_is_active?: boolean
          p_price_delta_cents?: number
          p_product_id?: string
          p_sku?: string
          p_stock_quantity?: number
          p_variant_id?: string
        }
        Returns: Json
      }
      manage_project_member: {
        Args: {
          p_action: string
          p_hourly_rate_override_cents?: number
          p_member_id?: string
          p_project_id?: string
          p_role?: string
          p_tracks_time?: boolean
          p_user_id?: string
        }
        Returns: Json
      }
      manage_project_milestone: {
        Args: {
          p_action: string
          p_description?: string
          p_due_date?: string
          p_milestone_id?: string
          p_name?: string
          p_project_id?: string
          p_sort_order?: number
        }
        Returns: Json
      }
      manage_project_template: {
        Args: {
          p_action: string
          p_client_name?: string
          p_description?: string
          p_name?: string
          p_project_id?: string
          p_spec?: Json
          p_start_date?: string
          p_template_id?: string
        }
        Returns: Json
      }
      manage_reconciliation_rule: {
        Args: {
          p_action: string
          p_match_field?: string
          p_match_type?: string
          p_name?: string
          p_pattern?: string
          p_priority?: number
          p_rule_id?: string
          p_suggested_account_code?: string
          p_suggested_category?: string
        }
        Returns: Json
      }
      manage_recurring_service_order: {
        Args: {
          p_action: string
          p_order_id?: string
          p_rule?: string
          p_until?: string
        }
        Returns: Json
      }
      manage_redirect: {
        Args: {
          p_action: string
          p_from_path?: string
          p_is_active?: boolean
          p_limit?: number
          p_note?: string
          p_redirect_id?: string
          p_status_code?: number
          p_to_path?: string
        }
        Returns: Json
      }
      manage_reference_check: {
        Args: {
          p_action: string
          p_application_id?: string
          p_notes?: string
          p_rating?: number
          p_referee_email?: string
          p_referee_name?: string
          p_referee_phone?: string
          p_reference_id?: string
          p_relationship?: string
          p_status?: string
        }
        Returns: Json
      }
      manage_reorder_rule: {
        Args: {
          p_action?: string
          p_is_active?: boolean
          p_lead_time_days?: number
          p_location?: string
          p_max_qty?: number
          p_min_qty?: number
          p_preferred_vendor?: string
          p_procurement_method?: string
          p_product?: string
          p_reorder_qty?: number
          p_rule_id?: string
        }
        Returns: Json
      }
      manage_routing_operation: {
        Args: {
          p_action: string
          p_bom_id?: string
          p_duration_minutes?: number
          p_id?: string
          p_name?: string
          p_sequence?: number
          p_work_center_id?: string
        }
        Returns: Json
      }
      manage_salary_advance: {
        Args: {
          p_action: string
          p_advance_id?: string
          p_amount_cents?: number
          p_employee_id?: string
          p_granted_date?: string
          p_post_journal?: boolean
          p_reason?: string
        }
        Returns: Json
      }
      manage_salary_grade: {
        Args: {
          p_action: string
          p_code?: string
          p_currency?: string
          p_employee_id?: string
          p_grade_id?: string
          p_is_active?: boolean
          p_level?: number
          p_max_cents?: number
          p_mid_cents?: number
          p_min_cents?: number
          p_name?: string
          p_notes?: string
        }
        Returns: Json
      }
      manage_salary_structure: {
        Args: {
          p_action: string
          p_active?: boolean
          p_amount_cents?: number
          p_base_salary_cents?: number
          p_component_id?: string
          p_component_type?: string
          p_description?: string
          p_employee_id?: string
          p_label?: string
          p_name?: string
          p_pct_of_base?: number
          p_structure_id?: string
          p_taxable?: boolean
        }
        Returns: Json
      }
      manage_service_credit: {
        Args: {
          p_action: string
          p_amount_cents?: number
          p_company_id?: string
          p_credit_id?: string
          p_currency?: string
          p_customer_email?: string
          p_notes?: string
          p_reason?: string
          p_violation_id?: string
        }
        Returns: Json
      }
      manage_service_package: {
        Args: {
          p_action: string
          p_active?: boolean
          p_description?: string
          p_lines?: Json
          p_name?: string
          p_order_id?: string
          p_package_id?: string
        }
        Returns: Json
      }
      manage_service_sla: {
        Args: {
          p_action: string
          p_order_id?: string
          p_resolution_hours?: number
          p_response_hours?: number
        }
        Returns: Json
      }
      manage_shift: {
        Args: {
          p_action: string
          p_break_minutes?: number
          p_employee_id?: string
          p_end_time?: string
          p_location?: string
          p_notes?: string
          p_role?: string
          p_shift_date?: string
          p_shift_id?: string
          p_start_time?: string
          p_status?: string
          p_week_start?: string
        }
        Returns: Json
      }
      manage_shipment_customs: {
        Args: {
          p_action: string
          p_contents_type?: string
          p_currency?: string
          p_customs_value_cents?: number
          p_destination_country?: string
          p_incoterm?: string
          p_items?: Json
          p_shipment_id: string
        }
        Returns: Json
      }
      manage_shipping_rate: {
        Args: {
          p_action: string
          p_allow_overlap?: boolean
          p_carrier_id?: string
          p_countries?: string[]
          p_currency?: string
          p_dim_divisor?: number
          p_max_weight_grams?: number
          p_min_weight_grams?: number
          p_name?: string
          p_price_cents?: number
          p_rate_id?: string
        }
        Returns: Json
      }
      manage_site_template: {
        Args: {
          p_action: string
          p_category?: string
          p_description?: string
          p_icon?: string
          p_is_active?: boolean
          p_name?: string
          p_tagline?: string
          p_template?: string
          p_template_json?: Json
        }
        Returns: Json
      }
      manage_sla_clock: {
        Args: {
          p_action: string
          p_entity_id?: string
          p_entity_type?: string
          p_reason?: string
        }
        Returns: Json
      }
      manage_sla_escalation: {
        Args: { p_action: string; p_actions?: Json; p_policy_id: string }
        Returns: Json
      }
      manage_sla_remediation: {
        Args: {
          p_action: string
          p_assigned_to?: string
          p_note?: string
          p_violation_id?: string
        }
        Returns: Json
      }
      manage_sla_tier: {
        Args: {
          p_action: string
          p_assignment_id?: string
          p_company_id?: string
          p_customer_email?: string
          p_description?: string
          p_name?: string
          p_threshold_multiplier?: number
          p_tier_id?: string
        }
        Returns: Json
      }
      manage_subscription_plan: {
        Args: {
          p_action: string
          p_billing_interval?: string
          p_billing_interval_count?: number
          p_commitment_months?: number
          p_currency?: string
          p_description?: string
          p_features?: Json
          p_is_active?: boolean
          p_name?: string
          p_plan_id?: string
          p_product_name?: string
          p_trial_days?: number
          p_unit_amount_cents?: number
        }
        Returns: Json
      }
      manage_subsidiary: {
        Args: {
          p_action: string
          p_code?: string
          p_country?: string
          p_currency?: string
          p_is_active?: boolean
          p_journal_entry_id?: string
          p_name?: string
          p_notes?: string
          p_subsidiary_id?: string
        }
        Returns: Json
      }
      manage_task_dependency: {
        Args: {
          p_action: string
          p_depends_on_task_id?: string
          p_project_id?: string
          p_task_id?: string
        }
        Returns: Json
      }
      manage_task_workflow: {
        Args: {
          p_action: string
          p_enforce_dependencies?: boolean
          p_project_id: string
          p_require_subtasks_done?: boolean
          p_transitions?: Json
        }
        Returns: Json
      }
      manage_timesheet_approval: {
        Args: {
          p_action: string
          p_employee_id?: string
          p_end_date: string
          p_notes?: string
          p_start_date: string
          p_user_id?: string
        }
        Returns: Json
      }
      manage_training: {
        Args: {
          p_action: string
          p_award_certification?: boolean
          p_category?: string
          p_cost_cents?: number
          p_course_id?: string
          p_description?: string
          p_due_date?: string
          p_duration_hours?: number
          p_employee_id?: string
          p_is_active?: boolean
          p_mandatory?: boolean
          p_notes?: string
          p_provider?: string
          p_score?: string
          p_title?: string
          p_url?: string
          p_valid_months?: number
        }
        Returns: Json
      }
      manage_vendor_price: {
        Args: {
          p_action: string
          p_currency?: string
          p_id?: string
          p_is_preferred?: boolean
          p_lead_time_days?: number
          p_min_order_quantity?: number
          p_notes?: string
          p_price_tier_min_qty?: number
          p_product_id?: string
          p_unit_price_cents?: number
          p_valid_from?: string
          p_valid_until?: string
          p_vendor_id?: string
          p_vendor_sku?: string
        }
        Returns: Json
      }
      manage_wiki_hierarchy: {
        Args: { p_action: string; p_parent_slug?: string; p_slug?: string }
        Returns: Json
      }
      manage_wiki_permissions: {
        Args: {
          p_action: string
          p_editable_by?: string
          p_slug?: string
          p_visibility?: string
        }
        Returns: Json
      }
      manage_work_center: {
        Args: {
          p_action: string
          p_capacity_per_hour?: number
          p_code?: string
          p_cost_per_hour_cents?: number
          p_id?: string
          p_name?: string
        }
        Returns: Json
      }
      mark_contract_obligation_status: {
        Args: { _notes?: string; _obligation_id: string; _status: string }
        Returns: Json
      }
      mark_expense_report_paid: {
        Args: {
          p_bank_account?: string
          p_liability_account?: string
          p_method?: string
          p_notes?: string
          p_paid_at?: string
          p_reference?: string
          p_report_id: string
        }
        Returns: Json
      }
      mark_invoice_viewed_by_token: {
        Args: { p_token: string }
        Returns: undefined
      }
      mark_payroll_paid: {
        Args: { p_payment_date?: string; p_run_id: string }
        Returns: Json
      }
      mark_service_delivered: {
        Args: { p_subscription_id: string }
        Returns: undefined
      }
      mark_social_post_posted: {
        Args: {
          _external_ref?: string
          _external_url?: string
          _post_id: string
        }
        Returns: {
          blog_post_id: string | null
          campaign_id: string | null
          channel: string
          content: string
          created_at: string
          created_by: string | null
          error: string | null
          external_ref: string | null
          external_url: string | null
          id: string
          link_url: string | null
          media_url: string | null
          posted_at: string | null
          scheduled_at: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "social_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_voice_callback_done: {
        Args: { p_call_id: string; p_outcome?: string }
        Returns: Json
      }
      mark_webinar_attendance: {
        Args: { p_attended?: boolean; p_registration_id: string }
        Returns: Json
      }
      match_consultants: {
        Args: {
          match_count?: number
          only_active?: boolean
          query_embedding: string
          query_text?: string
          rrf_k?: number
          semantic_weight?: number
        }
        Returns: {
          availability: string
          experience_years: number
          hybrid_score: number
          id: string
          name: string
          semantic_rank: number
          semantic_score: number
          skills: string[]
          summary: string
          text_rank: number
          text_score: number
          title: string
        }[]
      }
      match_internal_candidates: {
        Args: { p_job_posting_id: string; p_limit?: number }
        Returns: Json
      }
      match_invoice_to_receipt: {
        Args: { p_invoice_id: string; p_tolerance_pct?: number }
        Returns: Json
      }
      match_po_to_invoice: {
        Args: { p_invoice_id: string; p_variance_tolerance_pct?: number }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          currency: string
          due_date: string | null
          id: string
          invoice_date: string
          invoice_number: string
          match_status: string
          notes: string | null
          paid_at: string | null
          partner_bank_id: string | null
          partner_id: string | null
          purchase_order_id: string | null
          status: string
          subtotal_cents: number
          tax_cents: number
          total_cents: number
          updated_at: string
          variance_cents: number
          variance_notes: string | null
          vendor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "vendor_invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mcp_approve_payroll_run: { Args: { args: Json }; Returns: Json }
      mcp_create_payroll_run: { Args: { args: Json }; Returns: Json }
      mcp_dispose_fixed_asset: { Args: { args: Json }; Returns: Json }
      mcp_global_search: {
        Args: { p_result_limit?: number; p_search_query: string }
        Returns: {
          entity_id: string
          entity_type: string
          rank: number
          subtitle: string
          title: string
          url: string
        }[]
      }
      mcp_list_payroll_lines: { Args: { args: Json }; Returns: Json }
      mcp_list_payroll_runs: { Args: { args: Json }; Returns: Json }
      mcp_mark_payroll_paid: { Args: { args: Json }; Returns: Json }
      mcp_register_fixed_asset: { Args: { args: Json }; Returns: Json }
      mcp_revalue_open_balances: { Args: { args: Json }; Returns: Json }
      mcp_run_monthly_depreciation: { Args: { args: Json }; Returns: Json }
      mcp_set_exchange_rate: { Args: { args: Json }; Returns: Json }
      merge_duplicate_partners: { Args: { p_dry_run?: boolean }; Returns: Json }
      merge_leads: {
        Args: { p_duplicate_id: string; p_primary_id: string }
        Returns: Json
      }
      migrate_customer_addresses: {
        Args: { p_dry_run?: boolean }
        Returns: Json
      }
      migrate_order_addresses: { Args: { p_dry_run?: boolean }; Returns: Json }
      moderate_blog_comment: {
        Args: { _comment_id: string; _status: string }
        Returns: {
          author_email: string
          author_name: string
          author_url: string | null
          body: string
          created_at: string
          id: string
          ip_address: string | null
          moderated_at: string | null
          moderated_by: string | null
          parent_id: string | null
          post_id: string
          status: string
          updated_at: string
          user_agent: string | null
        }
        SetofOptions: {
          from: "*"
          to: "blog_comments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      move_application_stage: {
        Args: {
          p_application_id: string
          p_comment?: string
          p_rejected_reason?: string
          p_to_stage: string
        }
        Returns: Json
      }
      mrp_reorder_run: { Args: { p_dry_run?: boolean }; Returns: Json }
      next_business_day: { Args: { p_from: string }; Returns: string }
      next_document_number: {
        Args: { p_kind: string; p_prefix: string }
        Returns: string
      }
      next_mo_number: { Args: never; Returns: string }
      normalize_email: { Args: { p_email: string }; Returns: string }
      normalize_thread_key: {
        Args: { p_subject: string; p_thread_id: string }
        Returns: string
      }
      open_pos_session: {
        Args: {
          p_cashier_name?: string
          p_opening_cash_cents?: number
          p_register_id: string
        }
        Returns: string
      }
      opening_balances_for_year: { Args: { p_year: number }; Returns: Json }
      partner_address: {
        Args: { p_partner_id: string; p_type: string }
        Returns: string
      }
      partner_commercial_fields: { Args: never; Returns: string[] }
      partner_fiscal_position: { Args: { p_partner_id: string }; Returns: Json }
      partner_language: { Args: { p_partner_id: string }; Returns: Json }
      partner_open_items: { Args: { p_role?: string }; Returns: Json }
      partner_payout_account: { Args: { p_partner_id: string }; Returns: Json }
      pay_vendor_invoice: {
        Args: {
          p_bank_account?: string
          p_pay_date?: string
          p_vendor_invoice_id: string
        }
        Returns: Json
      }
      payroll_timesheet_basis: {
        Args: { p_period_date?: string }
        Returns: Json
      }
      pick_vendor_price: {
        Args: {
          p_at?: string
          p_product_id: string
          p_quantity?: number
          p_vendor_id?: string
        }
        Returns: {
          created_at: string
          currency: string
          id: string
          is_preferred: boolean
          lead_time_days: number | null
          min_order_quantity: number | null
          notes: string | null
          partner_id: string | null
          price_tier_min_qty: number
          product_id: string
          unit_price_cents: number
          updated_at: string
          valid_from: string | null
          valid_until: string | null
          vendor_id: string
          vendor_sku: string | null
        }
        SetofOptions: {
          from: "*"
          to: "vendor_products"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      platform_default_currency: { Args: never; Returns: string }
      po_invoiced_value_cents: {
        Args: { p_exclude_invoice_id?: string; p_purchase_order_id: string }
        Returns: number
      }
      pos_sale_to_invoice: {
        Args: {
          p_customer_email?: string
          p_customer_name?: string
          p_due_in_days?: number
          p_sale_id: string
        }
        Returns: Json
      }
      post_manual_depreciation: {
        Args: {
          p_amount_cents: number
          p_asset_id: string
          p_period_date?: string
          p_reason?: string
        }
        Returns: Json
      }
      post_to_cowork_chat: {
        Args: { p_author_name?: string; p_content: string; p_metadata?: Json }
        Returns: Json
      }
      post_units_depreciation: {
        Args: {
          p_asset_id: string
          p_notes?: string
          p_period_date?: string
          p_units: number
        }
        Returns: Json
      }
      post_weekly_knowledge_to_river: { Args: never; Returns: Json }
      predict_lead_score: {
        Args: { p_apply?: boolean; p_email?: string; p_lead_id?: string }
        Returns: Json
      }
      prepare_vat_return: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      preview_payroll_period: {
        Args: { p_month: number; p_year: number }
        Returns: {
          employee_email: string
          employee_id: string
          employee_name: string
          expense_count: number
          expense_ids: string[]
          expense_reimbursement_cents: number
          leave_request_ids: string[]
          other_leave_days: number
          parental_days: number
          personal_number: string
          representation_cents: number
          sick_days: number
          vacation_days: number
        }[]
      }
      process_due_social_posts: {
        Args: never
        Returns: {
          channel: string
          post_id: string
          status: string
        }[]
      }
      procurement_run: {
        Args: never
        Returns: {
          rules_evaluated: number
          suggestions_created: number
        }[]
      }
      product_is_lot_tracked: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      progress_work_order: {
        Args: {
          p_action: string
          p_actual_minutes?: number
          p_work_order_id: string
        }
        Returns: Json
      }
      project_cost_forecast: { Args: { p_project_id: string }; Returns: Json }
      propose_accruals: { Args: { p_year: number }; Returns: Json }
      propose_annual_depreciation: { Args: { p_year: number }; Returns: Json }
      propose_posting_templates: {
        Args: { p_locale?: string; p_templates?: Json }
        Returns: Json
      }
      publish_scheduled_pages: { Args: never; Returns: Json }
      publish_webinar: { Args: { p_webinar_id: string }; Returns: Json }
      purge_audit_logs_past_retention: { Args: never; Returns: Json }
      purge_stale_prospects: {
        Args: { p_dry_run?: boolean; p_months?: number }
        Returns: Json
      }
      quote_line_items_discount_valid: {
        Args: { items: Json }
        Returns: boolean
      }
      reap_stale_task_leases: { Args: never; Returns: Json }
      receive_purchase_order: {
        Args: {
          p_lines: Json
          p_notes?: string
          p_purchase_order_id: string
          p_received_date?: string
          p_to_location_id?: string
        }
        Returns: Json
      }
      receive_return: { Args: { p_return_id: string }; Returns: Json }
      reconcile_invoice_payments:
        | {
            Args: {
              p_bank_transaction_ids: string[]
              p_invoice_id: string
              p_notes?: string
            }
            Returns: {
              created_at: string
              currency: string
              id: string
              invoice_id: string
              invoice_total_cents: number
              journal_entry_id: string | null
              notes: string | null
              reconciled_amount_cents: number
              reconciled_at: string
              reconciled_by: string | null
              reversal_journal_entry_id: string | null
              reversal_reason: string | null
              reversed_at: string | null
              reversed_by: string | null
              status: string
              updated_at: string
            }
            SetofOptions: {
              from: "*"
              to: "payment_reconciliations"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_bank_transaction_ids: string[]
              p_invoice_id: string
              p_notes?: string
              p_skip_auth?: boolean
            }
            Returns: {
              created_at: string
              currency: string
              id: string
              invoice_id: string
              invoice_total_cents: number
              journal_entry_id: string | null
              notes: string | null
              reconciled_amount_cents: number
              reconciled_at: string
              reconciled_by: string | null
              reversal_journal_entry_id: string | null
              reversal_reason: string | null
              reversed_at: string | null
              reversed_by: string | null
              status: string
              updated_at: string
            }
            SetofOptions: {
              from: "*"
              to: "payment_reconciliations"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      reconcile_lotless_outgoing: { Args: never; Returns: Json }
      reconciliation_report: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      record_churn_reason: {
        Args: {
          p_feedback?: string
          p_nps_score?: number
          p_reason: Database["public"]["Enums"]["churn_reason_category"]
          p_subscription_id: string
          p_would_return?: boolean
        }
        Returns: string
      }
      record_delivery_proof: {
        Args: {
          p_notes?: string
          p_photo_urls?: string[]
          p_shipment_id: string
          p_signature_url?: string
          p_signed_by?: string
        }
        Returns: Json
      }
      record_email_event: {
        Args: {
          p_communication_id?: string
          p_event_type: string
          p_hard_bounce?: boolean
          p_message_id: string
          p_payload?: Json
          p_recipient?: string
        }
        Returns: {
          communication_id: string | null
          created_at: string
          event_type: string
          hard_bounce: boolean
          id: string
          message_id: string | null
          payload: Json
          recipient: string | null
        }
        SetofOptions: {
          from: "*"
          to: "email_events"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_experiment_conversion: {
        Args: { p_slug: string; p_visitor_id: string }
        Returns: Json
      }
      record_invoice_payment:
        | {
            Args: {
              p_amount_cents: number
              p_invoice_id: string
              p_method?: string
              p_paid_at?: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_amount_cents: number
              p_invoice_id: string
              p_method?: string
              p_paid_at?: string
              p_reference?: string
            }
            Returns: Json
          }
      record_petty_cash_count: {
        Args: {
          p_cash_account_code: string
          p_count_date?: string
          p_counted_cents: number
          p_currency?: string
          p_diff_account_code?: string
          p_notes?: string
        }
        Returns: Json
      }
      record_pos_sale: {
        Args: {
          p_customer_email?: string
          p_discount_cents?: number
          p_lines: Json
          p_payment_method?: string
          p_register_id: string
          p_session_id: string
        }
        Returns: Json
      }
      record_pos_sale_v2: {
        Args: {
          p_customer_email?: string
          p_customer_id?: string
          p_discount_cents?: number
          p_lines: Json
          p_metadata?: Json
          p_payments: Json
          p_register_id: string
          p_session_id: string
        }
        Returns: Json
      }
      record_visit_proof: {
        Args: {
          p_notes?: string
          p_photo_urls?: Json
          p_signature_url?: string
          p_signed_by?: string
          p_visit_id: string
        }
        Returns: Json
      }
      record_visit_time: {
        Args: { p_action: string; p_at?: string; p_visit_id: string }
        Returns: Json
      }
      recruitment_analytics: {
        Args: { p_days?: number; p_job_posting_id?: string }
        Returns: Json
      }
      redeem_discount_code: { Args: { p_code_id: string }; Returns: boolean }
      redeem_gift_card: {
        Args: { p_amount_cents: number; p_code: string }
        Returns: Json
      }
      refund_pos_sale: {
        Args: {
          p_lines?: Json
          p_method?: string
          p_reason?: string
          p_sale_id: string
          p_session_id?: string
        }
        Returns: Json
      }
      refund_return: {
        Args: {
          p_final?: boolean
          p_method?: string
          p_refund_cents: number
          p_return_id: string
        }
        Returns: Json
      }
      register_booking_cron: {
        Args: { p_anon_key: string; p_supabase_url: string }
        Returns: Json
      }
      register_fixed_asset: {
        Args: {
          p_accumulated_account?: string
          p_asset_account?: string
          p_cost_cents: number
          p_create_journal_entry?: boolean
          p_credit_account?: string
          p_declining_rate?: number
          p_depreciation_account?: string
          p_description?: string
          p_in_service_date?: string
          p_method?: string
          p_name: string
          p_purchase_date?: string
          p_salvage_cents?: number
          p_useful_life_months: number
        }
        Returns: {
          accumulated_account: string
          accumulated_cents: number
          asset_account: string
          cost_cents: number
          created_at: string
          declining_rate: number | null
          depreciation_account: string
          depreciation_method: string
          description: string | null
          disposed_amount_cents: number | null
          disposed_at: string | null
          id: string
          in_service_date: string
          location: string | null
          name: string
          parent_asset_id: string | null
          purchase_date: string
          salvage_cents: number
          status: string
          total_expected_units: number | null
          units_depreciated: number
          updated_at: string
          useful_life_months: number
        }
        SetofOptions: {
          from: "*"
          to: "fixed_assets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      register_flowpilot_cron: {
        Args: { p_anon_key: string; p_supabase_url: string }
        Returns: Json
      }
      register_for_webinar: {
        Args: {
          p_email: string
          p_name: string
          p_phone?: string
          p_webinar_id: string
        }
        Returns: Json
      }
      register_knowledge_indexer_cron: {
        Args: { p_anon_key: string; p_supabase_url: string }
        Returns: Json
      }
      register_retrieval_cron: {
        Args: { p_anon_key: string; p_supabase_url: string }
        Returns: Json
      }
      register_visitor_intent_trigger: {
        Args: { p_anon_key: string; p_supabase_url: string }
        Returns: Json
      }
      regression_ticket_escalations: { Args: never; Returns: Json }
      reject_pending_operation: {
        Args: { p_id: string; p_reason?: string }
        Returns: Json
      }
      reject_procurement_suggestion: {
        Args: { p_id: string; p_reason?: string }
        Returns: undefined
      }
      release_agent_conversations: {
        Args: { p_agent_id: string }
        Returns: {
          channel: string
          channel_thread_id: string
          conversation_id: string
          customer_name: string
        }[]
      }
      release_agent_lock: { Args: { p_lane: string }; Returns: undefined }
      remove_email_suppression: { Args: { p_email: string }; Returns: boolean }
      render_pos_receipt: { Args: { p_sale_id: string }; Returns: Json }
      reopen_accounting_period: {
        Args: { p_month: number; p_reason?: string; p_year: number }
        Returns: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          entry_count: number | null
          fiscal_year: number
          id: string
          notes: string | null
          period_month: number
          reopened_at: string | null
          reopened_by: string | null
          status: Database["public"]["Enums"]["accounting_period_status"]
          total_credit_cents: number | null
          total_debit_cents: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "accounting_periods"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reorder_preferred_vendor: {
        Args: { p_location_id?: string; p_product_id: string }
        Returns: {
          lead_time_days: number
          min_order_quantity: number
          unit_price_cents: number
          vendor_id: string
          vendor_name: string
          vendor_source: string
        }[]
      }
      reparent_lead_partners: { Args: { p_dry_run?: boolean }; Returns: Json }
      request_back_in_stock: {
        Args: { p_email: string; p_product_id: string }
        Returns: undefined
      }
      request_callback: {
        Args: {
          p_action: string
          p_callback_id?: string
          p_conversation_id?: string
          p_customer_email?: string
          p_customer_name?: string
          p_customer_phone?: string
          p_notes?: string
          p_preferred_time?: string
        }
        Returns: Json
      }
      request_entity_approval: {
        Args: {
          p_amount_cents?: number
          p_entity_id: string
          p_entity_type: string
          p_reason?: string
        }
        Returns: Json
      }
      request_skill_approval: {
        Args: {
          p_activity_id: string
          p_agent?: string
          p_amount_cents?: number
          p_args: Json
          p_conversation_id?: string
          p_currency?: string
          p_reason?: string
          p_skill_id: string
          p_skill_name: string
        }
        Returns: string
      }
      reserve_stock: {
        Args: {
          p_location_id: string
          p_lot_id?: string
          p_notes?: string
          p_product_id: string
          p_quantity: number
          p_reference_id?: string
          p_reference_type?: string
        }
        Returns: string
      }
      reset_all_role_module_access: { Args: never; Returns: undefined }
      reset_module_data: {
        Args: { p_dry_run?: boolean; p_module: string; p_run_id?: string }
        Returns: Json
      }
      reset_role_module_access: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      reset_site_data: { Args: { p_confirm: string }; Returns: Json }
      resolve_agent_trust: {
        Args: {
          p_agent_type: string
          p_base_trust: string
          p_skill_category: string
          p_skill_name: string
        }
        Returns: string
      }
      strip_agent_internal_args: { Args: { p_args: Json }; Returns: Json }
      resolve_approval: {
        Args: {
          p_comment?: string
          p_decision: Database["public"]["Enums"]["approval_decision_kind"]
          p_request_id: string
        }
        Returns: {
          amount_cents: number | null
          chain_id: string | null
          context: Json | null
          created_at: string
          currency: string
          current_step: number | null
          entity_id: string
          entity_type: string
          executed_at: string | null
          id: string
          reason: string | null
          requested_by: string | null
          required_role: Database["public"]["Enums"]["app_role"]
          resolved_at: string | null
          resolved_by: string | null
          rule_id: string | null
          status: Database["public"]["Enums"]["approval_status"]
          step_entered_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "approval_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resolve_document_share: {
        Args: { _token: string }
        Returns: {
          document_id: string
          file_name: string
          file_type: string
          file_url: string
          permissions: string
          title: string
        }[]
      }
      resolve_document_signature_request: {
        Args: { _token: string }
        Returns: {
          document_id: string
          expires_at: string
          file_name: string
          file_type: string
          file_url: string
          message: string
          request_id: string
          signed_at: string
          signer_email: string
          signer_name: string
          status: string
          title: string
        }[]
      }
      resolve_inbound_unit_cost: {
        Args: {
          p_product_id: string
          p_reference_id: string
          p_reference_type: string
        }
        Returns: number
      }
      resolve_pricelist_price: {
        Args: {
          p_at?: string
          p_at_time?: string
          p_company_id?: string
          p_currency?: string
          p_lead_id?: string
          p_product_id: string
          p_quantity?: number
        }
        Returns: {
          price_cents: number
          pricelist_id: string
          pricelist_name: string
          source: string
        }[]
      }
      resolve_redirect: { Args: { p_path: string }; Returns: Json }
      resolve_vendor_price: {
        Args: {
          p_at?: string
          p_product_id: string
          p_quantity?: number
          p_vendor_id?: string
        }
        Returns: Json
      }
      resource_capacity_report: {
        Args: {
          p_capacity_hours_per_week?: number
          p_project_id?: string
          p_weeks?: number
        }
        Returns: Json
      }
      restock_demo_products: { Args: never; Returns: Json }
      return_reason_report: { Args: { p_days?: number }; Returns: Json }
      revalue_fixed_asset: {
        Args: {
          p_asset_id: string
          p_impairment_account?: string
          p_new_value_cents: number
          p_reason?: string
          p_revaluation_date?: string
          p_reversal_account?: string
        }
        Returns: Json
      }
      revalue_open_balances: {
        Args: {
          p_ap_account?: string
          p_ar_account?: string
          p_fx_gain_account?: string
          p_fx_loss_account?: string
          p_revaluation_date?: string
        }
        Returns: Json
      }
      route_conversation_to_agent: {
        Args: {
          p_conversation_id: string
          p_reason?: string
          p_urgency?: string
        }
        Returns: Json
      }
      run_contract_billing: { Args: never; Returns: Json }
      run_gmail_reconcile: { Args: never; Returns: Json }
      run_monthly_depreciation: {
        Args: { p_period_date?: string }
        Returns: Json
      }
      run_period_lock_tests: {
        Args: never
        Returns: {
          detail: string
          passed: boolean
          test_name: string
        }[]
      }
      run_preventive_maintenance: { Args: never; Returns: Json }
      run_reconciliation_tests: {
        Args: never
        Returns: {
          detail: string
          passed: boolean
          test_name: string
        }[]
      }
      run_recurring_quotes: { Args: never; Returns: Json }
      run_sla_sweep: { Args: { p_entity_type?: string }; Returns: Json }
      run_subscription_billing: { Args: never; Returns: Json }
      run_ticket_escalations: { Args: never; Returns: Json }
      run_trial_conversions: { Args: never; Returns: Json }
      run_year_end: {
        Args: { p_confirm?: boolean; p_year: number }
        Returns: Json
      }
      sandbox_reset_wipe: { Args: { p_confirm: string }; Returns: Json }
      sandbox_seed_o2c: { Args: never; Returns: Json }
      sandbox_seed_p2p: { Args: never; Returns: Json }
      sandbox_seed_rma: { Args: never; Returns: Json }
      sandbox_seed_subscriptions: { Args: never; Returns: Json }
      sandbox_seed_subscriptions_body: { Args: never; Returns: Json }
      sandbox_seed_subscriptions_core: { Args: never; Returns: Json }
      sandbox_teardown_chains: { Args: never; Returns: Json }
      save_fit_assessment: {
        Args: { p_company_id: string; p_fit: Json }
        Returns: Json
      }
      schedule_cron_job: {
        Args: {
          p_body: string
          p_headers: string
          p_jobname: string
          p_schedule: string
          p_url: string
        }
        Returns: boolean
      }
      schedule_interview: {
        Args: {
          p_action: string
          p_application_id?: string
          p_end?: string
          p_feedback?: string
          p_interview_id?: string
          p_interviewer_id?: string
          p_kind?: string
          p_location?: string
          p_meeting_url?: string
          p_rating?: number
          p_start?: string
        }
        Returns: Json
      }
      schedule_return_pickup: {
        Args: {
          p_address_line1?: string
          p_address_line2?: string
          p_carrier?: string
          p_city?: string
          p_country?: string
          p_notes?: string
          p_pickup_date: string
          p_pickup_window?: string
          p_postal_code?: string
          p_rma_id: string
        }
        Returns: {
          address_line1: string | null
          address_line2: string | null
          carrier: string | null
          city: string | null
          country: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          pickup_date: string
          pickup_number: string
          pickup_window: string | null
          postal_code: string | null
          rma_id: string
          status: string
          tracking_reference: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "return_pickups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      schedule_voice_callback: {
        Args: { p_agent_id?: string; p_call_id: string; p_scheduled_at: string }
        Returns: Json
      }
      search_knowledge_chunks: {
        Args: {
          match_count?: number
          query_embedding?: string
          query_text: string
          rrf_k?: number
          semantic_weight?: number
          sources?: string[]
        }
        Returns: {
          chunk_id: string
          content: string
          entity_id: string
          hybrid_score: number
          metadata: Json
          semantic_score: number
          source_table: string
          text_score: number
          title: string
        }[]
      }
      search_memories_hybrid: {
        Args: {
          filter_category?: Database["public"]["Enums"]["agent_memory_category"]
          match_count?: number
          match_threshold?: number
          query_embedding?: string
          query_text: string
        }
        Returns: {
          category: Database["public"]["Enums"]["agent_memory_category"]
          id: string
          key: string
          search_type: string
          similarity: number
          value: Json
        }[]
      }
      search_memories_semantic: {
        Args: {
          filter_category?: Database["public"]["Enums"]["agent_memory_category"]
          match_count?: number
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          category: Database["public"]["Enums"]["agent_memory_category"]
          id: string
          key: string
          similarity: number
          value: Json
        }[]
      }
      search_tickets: {
        Args: { p_limit?: number; p_query: string; p_status?: string }
        Returns: Json
      }
      seed_chain_mode: { Args: never; Returns: string }
      seed_default_pipeline_stages: {
        Args: never
        Returns: {
          inserted: number
        }[]
      }
      seed_demo_accounting: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_approvals: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_blog: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_bookings: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      set_customer_facts: {
        Args: { p_company_id: string; p_values: Json }
        Returns: Json
      }
      seed_demo_companies: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_consultants: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_contracts: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_crm: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_deals: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_documents: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_ecommerce: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_expenses: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_hr: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_inventory: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_invoices: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_kb: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_newsletter: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_operations: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_pos: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_pricelists: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_projects: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_quotes: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_reconciliation: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_recruitment: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_sla: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_subscriptions: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_surveys: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_tickets: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_timesheets: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_vendors: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_demo_webinars: {
        Args: { p_run_id: string; p_scenario?: string }
        Returns: Json
      }
      seed_module_demo: {
        Args: { p_module: string; p_scenario?: string }
        Returns: Json
      }
      seed_stock_locations: { Args: never; Returns: Json }
      seed_trading_history: { Args: never; Returns: Json }
      select_shipping_carrier: {
        Args: {
          p_country?: string
          p_currency?: string
          p_preferred_carrier_code?: string
          p_preferred_carrier_id?: string
          p_weight_grams: number
        }
        Returns: Json
      }
      send_bulk_lead_email: {
        Args: {
          p_body_html: string
          p_dry_run?: boolean
          p_limit?: number
          p_min_score?: number
          p_sources?: string[]
          p_stage_key?: string
          p_statuses?: string[]
          p_subject: string
        }
        Returns: Json
      }
      send_dunning_reminders: {
        Args: { p_dry_run?: boolean }
        Returns: {
          customer_email: string
          days_overdue: number
          dunning_step: string
          invoice_id: string
          invoice_number: string
          total_cents: number
        }[]
      }
      send_purchase_order: {
        Args: { p_purchase_order_id: string }
        Returns: Json
      }
      service_order_to_invoice: {
        Args: { p_due_in_days?: number; p_order_id: string }
        Returns: Json
      }
      set_account_ledger_role: {
        Args: { p_account_code: string; p_role: string }
        Returns: Json
      }
      set_exchange_rate: {
        Args: {
          p_base: string
          p_quote: string
          p_rate: number
          p_rate_date?: string
          p_source?: string
        }
        Returns: {
          base_currency: string
          created_at: string
          id: string
          quote_currency: string
          rate: number
          rate_date: string
          source: string
        }
        SetofOptions: {
          from: "*"
          to: "exchange_rates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_flowpilot_heartbeat_cadence: {
        Args: { p_schedule: string }
        Returns: Json
      }
      set_media_alt_text: {
        Args: { p_alt_text: string; p_bucket?: string; p_storage_path: string }
        Returns: {
          alt_text: string | null
          bucket: string
          created_at: string
          created_by: string | null
          filename: string
          folder: string
          height: number | null
          id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string
          updated_at: string
          variants: Json
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "media_assets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_quote_item_selection: {
        Args: { _accept_token: string; _item_id: string; _selected: boolean }
        Returns: Json
      }
      set_return_item_action: {
        Args: { p_action: string; p_return_item_id: string }
        Returns: {
          chosen_action: string | null
          condition: string | null
          created_at: string
          id: string
          notes: string | null
          order_item_id: string | null
          product_id: string | null
          quantity: number
          restock: boolean
          restocked_at: string | null
          restocked_qty: number | null
          return_id: string
          suggested_action: string | null
          unit_refund_cents: number | null
        }
        SetofOptions: {
          from: "*"
          to: "return_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ship_picking: {
        Args: {
          p_carrier?: string
          p_picking_order_id: string
          p_tracking_number?: string
        }
        Returns: Json
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      sign_employment_contract: {
        Args: { p_contract_id: string; p_side?: string }
        Returns: {
          body_markdown: string
          created_at: string
          created_by: string | null
          currency: string
          employee_id: string
          employment_type: string
          end_date: string | null
          hourly_rate_cents: number | null
          id: string
          metadata: Json
          monthly_salary_cents: number | null
          notice_period_days: number | null
          probation_end_date: string | null
          sent_at: string | null
          signed_at: string | null
          signed_by_employee_at: string | null
          signed_by_employer_at: string | null
          start_date: string
          status: string
          template_id: string | null
          terminated_at: string | null
          termination_reason: string | null
          title: string
          updated_at: string
          weekly_hours: number | null
        }
        SetofOptions: {
          from: "*"
          to: "employment_contracts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      signoff_reconciliation: {
        Args: {
          p_bank_account_id: string
          p_notes?: string
          p_period_end: string
          p_period_start: string
          p_statement_balance_cents: number
        }
        Returns: Json
      }
      sla_clock_spec: {
        Args: { p_entity_type: string; p_metric: string }
        Returns: Json
      }
      sla_compliance_report: {
        Args: { p_days?: number; p_entity_type?: string }
        Returns: Json
      }
      sla_paused_minutes: {
        Args: {
          p_end: string
          p_entity_id: string
          p_entity_type: string
          p_start: string
          p_use_business_hours?: boolean
        }
        Returns: number
      }
      sla_severity_for: {
        Args: { p_actual: number; p_threshold: number }
        Returns: string
      }
      sla_ticket_deadline: { Args: { p_ticket_id: string }; Returns: Json }
      sla_tier_multiplier: {
        Args: { p_company_id: string; p_email: string }
        Returns: number
      }
      split_time_entry: {
        Args: {
          p_allocations: Json
          p_allow_total_change?: boolean
          p_entry_id: string
        }
        Returns: Json
      }
      start_mo: { Args: { p_mo_id: string }; Returns: Json }
      start_webinar: { Args: { p_webinar_id: string }; Returns: Json }
      stitch_visitor_to_lead: {
        Args: { p_lead_id: string; p_source?: string; p_visitor_id: string }
        Returns: Json
      }
      stock_virtual_available: {
        Args: { p_location_id?: string; p_product_id: string }
        Returns: {
          incoming: number
          on_hand: number
          reserved: number
          virtual: number
        }[]
      }
      submit_expense_report: { Args: { p_report_id: string }; Returns: Json }
      submit_support_request: {
        Args: {
          p_category?: string
          p_description?: string
          p_priority?: string
          p_subject: string
        }
        Returns: string
      }
      submit_survey_response: {
        Args: {
          _answers?: Json
          _comment?: string
          _score?: number
          _token: string
        }
        Returns: Json
      }
      subsidiary_ledger_report: {
        Args: { p_from?: string; p_subsidiary_code: string; p_to?: string }
        Returns: Json
      }
      summarize_candidate_pipeline: {
        Args: { p_job_id?: string; p_stuck_threshold_days?: number }
        Returns: Json
      }
      support_assign_conversation: {
        Args: {
          p_agent_id?: string
          p_conversation_id: string
          p_status?: string
        }
        Returns: Json
      }
      sweep_stale_voice_calls: { Args: never; Returns: number }
      timesheet_utilization_report: {
        Args: {
          p_capacity_hours_per_day?: number
          p_end_date: string
          p_start_date: string
        }
        Returns: Json
      }
      token_is_plausible: { Args: { p_token: string }; Returns: boolean }
      transfer_stock: {
        Args: {
          p_from_location_id: string
          p_lot_id?: string
          p_notes?: string
          p_product_id: string
          p_quantity: number
          p_to_location_id: string
        }
        Returns: string
      }
      trash_bin: {
        Args: {
          p_action?: string
          p_key?: string
          p_limit?: number
          p_revision_id?: string
          p_search?: string
          p_source?: string
        }
        Returns: Json
      }
      trash_text_from_jsonb: {
        Args: { p_data: Json; p_max?: number }
        Returns: string
      }
      trigger_procurement_for_mo: { Args: { p_mo_id: string }; Returns: Json }
      try_acquire_agent_lock: {
        Args: { p_lane: string; p_locked_by?: string; p_ttl_seconds?: number }
        Returns: boolean
      }
      unlock_reconciliation_signoff: {
        Args: { p_signoff_id: string }
        Returns: undefined
      }
      unreconcile_payment:
        | {
            Args: { p_reason?: string; p_reconciliation_id: string }
            Returns: {
              created_at: string
              currency: string
              id: string
              invoice_id: string
              invoice_total_cents: number
              journal_entry_id: string | null
              notes: string | null
              reconciled_amount_cents: number
              reconciled_at: string
              reconciled_by: string | null
              reversal_journal_entry_id: string | null
              reversal_reason: string | null
              reversed_at: string | null
              reversed_by: string | null
              status: string
              updated_at: string
            }
            SetofOptions: {
              from: "*"
              to: "payment_reconciliations"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_reason?: string
              p_reconciliation_id: string
              p_skip_auth?: boolean
            }
            Returns: {
              created_at: string
              currency: string
              id: string
              invoice_id: string
              invoice_total_cents: number
              journal_entry_id: string | null
              notes: string | null
              reconciled_amount_cents: number
              reconciled_at: string
              reconciled_by: string | null
              reversal_journal_entry_id: string | null
              reversal_reason: string | null
              reversed_at: string | null
              reversed_by: string | null
              status: string
              updated_at: string
            }
            SetofOptions: {
              from: "*"
              to: "payment_reconciliations"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      unschedule_cron_job: { Args: { p_jobname: string }; Returns: boolean }
      unsubscribe_newsletter: { Args: { p_token: string }; Returns: boolean }
      unsubscribe_newsletter_by_email: {
        Args: { p_email: string }
        Returns: boolean
      }
      upcoming_renewals: {
        Args: { p_days_ahead?: number }
        Returns: {
          cancel_at_period_end: boolean
          currency: string
          current_period_end: string
          customer_email: string
          customer_name: string
          days_until_renewal: number
          id: string
          product_name: string
          status: string
          unit_amount_cents: number
        }[]
      }
      update_cowork_document_extraction: {
        Args: {
          p_content_md?: string
          p_document_id: string
          p_error?: string
          p_status: string
        }
        Returns: undefined
      }
      update_fixed_asset: {
        Args: {
          p_asset_id: string
          p_description?: string
          p_location?: string
          p_name?: string
          p_parent_asset_id?: string
          p_total_expected_units?: number
        }
        Returns: Json
      }
      update_return_pickup: {
        Args: {
          p_pickup_date?: string
          p_pickup_id: string
          p_status?: string
          p_tracking_reference?: string
        }
        Returns: {
          address_line1: string | null
          address_line2: string | null
          carrier: string | null
          city: string | null
          country: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          pickup_date: string
          pickup_number: string
          pickup_window: string | null
          postal_code: string | null
          rma_id: string
          status: string
          tracking_reference: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "return_pickups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_rtv_status: {
        Args: { p_credit_memo_id?: string; p_rtv_id: string; p_status: string }
        Returns: {
          created_at: string
          created_by: string | null
          credit_memo_id: string | null
          credited_at: string | null
          expected_credit_cents: number
          id: string
          items: Json
          notes: string | null
          partner_id: string | null
          rma_id: string
          rtv_number: string
          sent_at: string | null
          status: string
          updated_at: string
          vendor_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "return_to_vendor"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_email_signature: {
        Args: {
          p_from_address?: string
          p_html: string
          p_is_default?: boolean
        }
        Returns: {
          created_at: string
          from_address: string | null
          html: string
          id: string
          is_default: boolean
          updated_at: string
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "email_signatures"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_email_template: {
        Args: {
          p_active?: boolean
          p_category?: string
          p_html: string
          p_name: string
          p_subject: string
          p_text?: string
          p_variables?: Json
        }
        Returns: {
          active: boolean
          category: string | null
          created_at: string
          created_by: string | null
          html: string
          id: string
          name: string
          subject: string
          text: string | null
          updated_at: string
          variables: Json
        }
        SetofOptions: {
          from: "*"
          to: "email_templates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_media_asset: {
        Args: {
          p_alt_text?: string
          p_bucket?: string
          p_filename?: string
          p_folder?: string
          p_height?: number
          p_mime_type?: string
          p_size_bytes?: number
          p_storage_path: string
          p_variants?: Json
          p_width?: number
        }
        Returns: {
          alt_text: string | null
          bucket: string
          created_at: string
          created_by: string | null
          filename: string
          folder: string
          height: number | null
          id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string
          updated_at: string
          variants: Json
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "media_assets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_stock_quant: {
        Args: {
          p_location_id: string
          p_lot_id?: string
          p_product_id: string
          p_qty_delta: number
        }
        Returns: undefined
      }
      utm_attribution_report: {
        Args: { _since?: string }
        Returns: {
          leads: number
          orders: number
          revenue_cents: number
          unique_visitors: number
          utm_campaign: string
          utm_medium: string
          utm_source: string
          visits: number
        }[]
      }
      validate_address: {
        Args: {
          p_city?: string
          p_country: string
          p_name?: string
          p_postal_code?: string
          p_street?: string
        }
        Returns: Json
      }
      validate_discount_code: {
        Args: { p_code: string; p_currency?: string; p_order_cents?: number }
        Returns: Json
      }
      vat_box_coverage: {
        Args: { p_from: string; p_locale?: string; p_to: string }
        Returns: Json
      }
      vendor_invoice_match_eval: {
        Args: { p_invoice_id: string; p_tolerance_pct?: number }
        Returns: Json
      }
      webinar_registration_count: {
        Args: { p_webinar_id: string }
        Returns: number
      }
      webinar_reminder_tick: { Args: never; Returns: Json }
      webinar_tick: { Args: never; Returns: Json }
      weekly_business_digest: {
        Args: { p_format?: string; p_period?: string }
        Returns: Json
      }
      wiki_page_history: {
        Args: {
          p_action: string
          p_limit?: number
          p_revision_id?: string
          p_slug?: string
        }
        Returns: Json
      }
      year_end_payroll_summary: { Args: { p_year?: number }; Returns: Json }
      year_end_readiness: { Args: { p_year?: number }; Returns: Json }
    }
    Enums: {
      a2a_activity_status: "success" | "error" | "pending" | "dispatched"
      a2a_direction: "inbound" | "outbound"
      a2a_peer_status: "active" | "paused" | "revoked"
      accounting_period_status: "open" | "closed" | "locked"
      activity_outcome_status:
        | "pending"
        | "success"
        | "partial"
        | "no_effect"
        | "negative"
        | "neutral"
        | "too_early"
      agent_activity_status:
        | "success"
        | "failed"
        | "pending_approval"
        | "approved"
        | "rejected"
        | "expired"
        | "refused"
      agent_memory_category:
        | "preference"
        | "context"
        | "fact"
        | "config"
        | "snapshot"
      agent_objective_status: "active" | "completed" | "paused" | "failed"
      agent_scope: "internal" | "external" | "both"
      agent_skill_category:
        | "content"
        | "crm"
        | "communication"
        | "automation"
        | "search"
        | "analytics"
        | "system"
        | "commerce"
        | "growth"
        | "testing"
        | "subscriptions"
      agent_type:
        | "flowpilot"
        | "chat"
        | "mcp"
        | "cron"
        | "automation"
        | "system"
        | "admin_ui"
        | "flowwork"
      app_role:
        | "writer"
        | "approver"
        | "admin"
        | "customer"
        | "employee"
        | "sales"
        | "hr"
        | "accounting"
        | "support"
        | "warehouse"
        | "marketing"
        | "purchasing"
        | "projects"
      application_stage:
        | "applied"
        | "screened"
        | "interview_scheduled"
        | "interviewed"
        | "offer_sent"
        | "hired"
        | "rejected"
        | "withdrawn"
      approval_decision_kind: "approve" | "reject"
      approval_status:
        | "pending"
        | "approved"
        | "rejected"
        | "cancelled"
        | "executed"
      automation_trigger_type: "cron" | "event" | "signal"
      churn_reason_category:
        | "too_expensive"
        | "missing_feature"
        | "switched_competitor"
        | "no_longer_needed"
        | "poor_support"
        | "technical_issues"
        | "temporary_pause"
        | "other"
      company_lifecycle_stage: "prospect" | "customer" | "churned"
      connection_direction: "outbound" | "inbound" | "bidirectional"
      connection_transport: "a2a" | "openresponses" | "mcp"
      contract_status:
        | "draft"
        | "pending_signature"
        | "active"
        | "expired"
        | "terminated"
      contract_type: "service" | "nda" | "employment" | "lease" | "other"
      deal_stage:
        | "lead"
        | "prospecting"
        | "qualified"
        | "proposal"
        | "negotiation"
        | "closed_won"
        | "closed_lost"
      employment_kind:
        | "full_time"
        | "part_time"
        | "contract"
        | "internship"
        | "temporary"
      invoice_status:
        | "draft"
        | "sent"
        | "partially_paid"
        | "paid"
        | "cancelled"
        | "overdue"
        | "void"
        | "booked"
        | "posted"
      job_posting_status: "draft" | "published" | "closed" | "archived"
      lead_status: "prospect" | "lead" | "opportunity" | "customer" | "lost"
      mo_status:
        | "draft"
        | "planned"
        | "confirmed"
        | "in_progress"
        | "done"
        | "cancelled"
      page_status: "draft" | "reviewing" | "published" | "archived"
      peer_transport: "a2a" | "openresponses" | "mcp_inbound"
      product_type: "one_time" | "recurring"
      project_task_priority: "low" | "medium" | "high" | "urgent"
      project_task_status: "todo" | "in_progress" | "review" | "done"
      purchase_order_status:
        | "draft"
        | "sent"
        | "confirmed"
        | "partially_received"
        | "received"
        | "cancelled"
      quote_status:
        | "draft"
        | "sent"
        | "accepted"
        | "rejected"
        | "expired"
        | "pending_approval"
        | "viewed"
        | "cancelled"
      renewal_type: "none" | "auto" | "manual"
      rfq_bid_status:
        | "pending"
        | "submitted"
        | "awarded"
        | "rejected"
        | "withdrawn"
      rfq_status:
        | "draft"
        | "sent"
        | "bidding"
        | "closed"
        | "awarded"
        | "cancelled"
      skill_origin: "bundled" | "managed" | "agent" | "user" | "a2a"
      skill_trust_level: "auto" | "notify" | "approve"
      subscription_status:
        | "trialing"
        | "provisioning"
        | "active"
        | "past_due"
        | "canceled"
        | "paused"
        | "incomplete"
        | "incomplete_expired"
        | "unpaid"
      ticket_category: "bug" | "feature" | "question" | "billing" | "other"
      ticket_priority: "low" | "medium" | "high" | "urgent"
      ticket_status:
        | "new"
        | "open"
        | "in_progress"
        | "waiting"
        | "resolved"
        | "closed"
      voice_call_direction: "inbound" | "outbound"
      voice_call_status:
        | "ringing"
        | "answered"
        | "missed"
        | "voicemail"
        | "completed"
        | "failed"
        | "busy"
        | "no_answer"
      voice_callback_status:
        | "none"
        | "pending"
        | "scheduled"
        | "completed"
        | "failed"
      webhook_event:
        | "page.published"
        | "page.updated"
        | "page.deleted"
        | "blog_post.published"
        | "blog_post.updated"
        | "blog_post.deleted"
        | "form.submitted"
        | "newsletter.subscribed"
        | "newsletter.unsubscribed"
        | "booking.submitted"
        | "order.created"
        | "order.paid"
        | "order.cancelled"
        | "order.refunded"
        | "product.created"
        | "product.updated"
        | "product.deleted"
        | "booking.confirmed"
        | "booking.cancelled"
        | "deal.created"
        | "deal.updated"
        | "deal.stage_changed"
        | "deal.won"
        | "deal.lost"
        | "company.created"
        | "company.updated"
        | "media.uploaded"
        | "media.deleted"
        | "global_block.updated"
        | "kb_article.published"
        | "kb_article.updated"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      a2a_activity_status: ["success", "error", "pending", "dispatched"],
      a2a_direction: ["inbound", "outbound"],
      a2a_peer_status: ["active", "paused", "revoked"],
      accounting_period_status: ["open", "closed", "locked"],
      activity_outcome_status: [
        "pending",
        "success",
        "partial",
        "no_effect",
        "negative",
        "neutral",
        "too_early",
      ],
      agent_activity_status: [
        "success",
        "failed",
        "pending_approval",
        "approved",
        "rejected",
        "expired",
        "refused",
      ],
      agent_memory_category: [
        "preference",
        "context",
        "fact",
        "config",
        "snapshot",
      ],
      agent_objective_status: ["active", "completed", "paused", "failed"],
      agent_scope: ["internal", "external", "both"],
      agent_skill_category: [
        "content",
        "crm",
        "communication",
        "automation",
        "search",
        "analytics",
        "system",
        "commerce",
        "growth",
        "testing",
        "subscriptions",
      ],
      agent_type: [
        "flowpilot",
        "chat",
        "mcp",
        "cron",
        "automation",
        "system",
        "admin_ui",
        "flowwork",
      ],
      app_role: [
        "writer",
        "approver",
        "admin",
        "customer",
        "employee",
        "sales",
        "hr",
        "accounting",
        "support",
        "warehouse",
        "marketing",
        "purchasing",
        "projects",
      ],
      application_stage: [
        "applied",
        "screened",
        "interview_scheduled",
        "interviewed",
        "offer_sent",
        "hired",
        "rejected",
        "withdrawn",
      ],
      approval_decision_kind: ["approve", "reject"],
      approval_status: ["pending", "approved", "rejected", "cancelled", "executed"],
      automation_trigger_type: ["cron", "event", "signal"],
      churn_reason_category: [
        "too_expensive",
        "missing_feature",
        "switched_competitor",
        "no_longer_needed",
        "poor_support",
        "technical_issues",
        "temporary_pause",
        "other",
      ],
      company_lifecycle_stage: ["prospect", "customer", "churned"],
      connection_direction: ["outbound", "inbound", "bidirectional"],
      connection_transport: ["a2a", "openresponses", "mcp"],
      contract_status: [
        "draft",
        "pending_signature",
        "active",
        "expired",
        "terminated",
      ],
      contract_type: ["service", "nda", "employment", "lease", "other"],
      deal_stage: [
        "lead",
        "prospecting",
        "qualified",
        "proposal",
        "negotiation",
        "closed_won",
        "closed_lost",
      ],
      employment_kind: [
        "full_time",
        "part_time",
        "contract",
        "internship",
        "temporary",
      ],
      invoice_status: [
        "draft",
        "sent",
        "partially_paid",
        "paid",
        "cancelled",
        "overdue",
        "void",
        "booked",
        "posted",
      ],
      job_posting_status: ["draft", "published", "closed", "archived"],
      lead_status: ["prospect", "lead", "opportunity", "customer", "lost"],
      mo_status: [
        "draft",
        "planned",
        "confirmed",
        "in_progress",
        "done",
        "cancelled",
      ],
      page_status: ["draft", "reviewing", "published", "archived"],
      peer_transport: ["a2a", "openresponses", "mcp_inbound"],
      product_type: ["one_time", "recurring"],
      project_task_priority: ["low", "medium", "high", "urgent"],
      project_task_status: ["todo", "in_progress", "review", "done"],
      purchase_order_status: [
        "draft",
        "sent",
        "confirmed",
        "partially_received",
        "received",
        "cancelled",
      ],
      quote_status: [
        "draft",
        "sent",
        "accepted",
        "rejected",
        "expired",
        "pending_approval",
        "viewed",
        "cancelled",
      ],
      renewal_type: ["none", "auto", "manual"],
      rfq_bid_status: [
        "pending",
        "submitted",
        "awarded",
        "rejected",
        "withdrawn",
      ],
      rfq_status: [
        "draft",
        "sent",
        "bidding",
        "closed",
        "awarded",
        "cancelled",
      ],
      skill_origin: ["bundled", "managed", "agent", "user", "a2a"],
      skill_trust_level: ["auto", "notify", "approve"],
      subscription_status: [
        "trialing",
        "provisioning",
        "active",
        "past_due",
        "canceled",
        "paused",
        "incomplete",
        "incomplete_expired",
        "unpaid",
      ],
      ticket_category: ["bug", "feature", "question", "billing", "other"],
      ticket_priority: ["low", "medium", "high", "urgent"],
      ticket_status: [
        "new",
        "open",
        "in_progress",
        "waiting",
        "resolved",
        "closed",
      ],
      voice_call_direction: ["inbound", "outbound"],
      voice_call_status: [
        "ringing",
        "answered",
        "missed",
        "voicemail",
        "completed",
        "failed",
        "busy",
        "no_answer",
      ],
      voice_callback_status: [
        "none",
        "pending",
        "scheduled",
        "completed",
        "failed",
      ],
      webhook_event: [
        "page.published",
        "page.updated",
        "page.deleted",
        "blog_post.published",
        "blog_post.updated",
        "blog_post.deleted",
        "form.submitted",
        "newsletter.subscribed",
        "newsletter.unsubscribed",
        "booking.submitted",
        "order.created",
        "order.paid",
        "order.cancelled",
        "order.refunded",
        "product.created",
        "product.updated",
        "product.deleted",
        "booking.confirmed",
        "booking.cancelled",
        "deal.created",
        "deal.updated",
        "deal.stage_changed",
        "deal.won",
        "deal.lost",
        "company.created",
        "company.updated",
        "media.uploaded",
        "media.deleted",
        "global_block.updated",
        "kb_article.published",
        "kb_article.updated",
      ],
    },
  },
} as const

