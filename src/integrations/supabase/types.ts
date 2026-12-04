export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      compute_partners: {
        Row: {
          active: boolean
          created_at: string
          gpu_types: Database["public"]["Enums"]["gpu_type"][]
          hours_available: number
          id: string
          name: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          gpu_types?: Database["public"]["Enums"]["gpu_type"][]
          hours_available?: number
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          created_at?: string
          gpu_types?: Database["public"]["Enums"]["gpu_type"][]
          hours_available?: number
          id?: string
          name?: string
        }
        Relationships: []
      }
      compute_requests: {
        Row: {
          created_at: string
          duration_days: number
          gpu_hours: number
          gpu_type: Database["public"]["Enums"]["gpu_type"]
          id: string
          partner_id: string | null
          purpose: string
          requester_id: string
          status: Database["public"]["Enums"]["compute_request_status"]
          title: string
        }
        Insert: {
          created_at?: string
          duration_days: number
          gpu_hours: number
          gpu_type: Database["public"]["Enums"]["gpu_type"]
          id?: string
          partner_id?: string | null
          purpose?: string
          requester_id: string
          status?: Database["public"]["Enums"]["compute_request_status"]
          title: string
        }
        Update: {
          created_at?: string
          duration_days?: number
          gpu_hours?: number
          gpu_type?: Database["public"]["Enums"]["gpu_type"]
          id?: string
          partner_id?: string | null
          purpose?: string
          requester_id?: string
          status?: Database["public"]["Enums"]["compute_request_status"]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "compute_requests_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "compute_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compute_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          creator_id: string
          creator_read_at: string
          id: string
          last_message_at: string
          member_id: string
          member_read_at: string
          project_id: string
        }
        Insert: {
          created_at?: string
          creator_id: string
          creator_read_at?: string
          id?: string
          last_message_at?: string
          member_id: string
          member_read_at?: string
          project_id: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          creator_read_at?: string
          id?: string
          last_message_at?: string
          member_id?: string
          member_read_at?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      endorsements: {
        Row: {
          created_at: string
          endorser_id: string
          id: string
          project_id: string
          quote: string
        }
        Insert: {
          created_at?: string
          endorser_id: string
          id?: string
          project_id: string
          quote: string
        }
        Update: {
          created_at?: string
          endorser_id?: string
          id?: string
          project_id?: string
          quote?: string
        }
        Relationships: [
          {
            foreignKeyName: "endorsements_endorser_id_fkey"
            columns: ["endorser_id"]
            isOneToOne: false
            referencedRelation: "endorsers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endorsements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      endorsers: {
        Row: {
          created_at: string
          id: string
          name: string
          title: string
          user_id: string | null
          verified: boolean
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          title?: string
          user_id?: string | null
          verified?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          title?: string
          user_id?: string | null
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "endorsers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fee_config: {
        Row: {
          country: string | null
          fixed: number
          id: string
          key: Database["public"]["Enums"]["fee_key"]
          pct: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          country?: string | null
          fixed?: number
          id?: string
          key: Database["public"]["Enums"]["fee_key"]
          pct: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          country?: string | null
          fixed?: number
          id?: string
          key?: Database["public"]["Enums"]["fee_key"]
          pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fee_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          actor_id: string | null
          amount: number
          created_at: string
          currency: string
          id: number
          kind: Database["public"]["Enums"]["ledger_kind"]
          metadata: Json
          pledge_id: string | null
          processor: string | null
          processor_ref: string | null
          project_id: string | null
          source: string
          user_id: string | null
        }
        Insert: {
          actor_id?: string | null
          amount: number
          created_at?: string
          currency?: string
          id?: never
          kind: Database["public"]["Enums"]["ledger_kind"]
          metadata?: Json
          pledge_id?: string | null
          processor?: string | null
          processor_ref?: string | null
          project_id?: string | null
          source?: string
          user_id?: string | null
        }
        Update: {
          actor_id?: string | null
          amount?: number
          created_at?: string
          currency?: string
          id?: never
          kind?: Database["public"]["Enums"]["ledger_kind"]
          metadata?: Json
          pledge_id?: string | null
          processor?: string | null
          processor_ref?: string | null
          project_id?: string | null
          source?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_pledge_id_fkey"
            columns: ["pledge_id"]
            isOneToOne: false
            referencedRelation: "pledges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      merge_suggestion_projects: {
        Row: {
          creator_id: string
          position: number
          project_id: string
          responded_at: string | null
          response: string
          suggestion_id: string
        }
        Insert: {
          creator_id: string
          position: number
          project_id: string
          responded_at?: string | null
          response?: string
          suggestion_id: string
        }
        Update: {
          creator_id?: string
          position?: number
          project_id?: string
          responded_at?: string | null
          response?: string
          suggestion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "merge_suggestion_projects_suggestion_id_fkey"
            columns: ["suggestion_id"]
            isOneToOne: false
            referencedRelation: "merge_suggestions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merge_suggestion_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merge_suggestion_projects_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      merge_suggestions: {
        Row: {
          created_at: string
          decided_at: string | null
          id: string
          merged_project_id: string | null
          reason: string
          status: string
          suggested_by: string
          title: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          id?: string
          merged_project_id?: string | null
          reason: string
          status?: string
          suggested_by: string
          title: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          id?: string
          merged_project_id?: string | null
          reason?: string
          status?: string
          suggested_by?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "merge_suggestions_suggested_by_fkey"
            columns: ["suggested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merge_suggestions_merged_project_id_fkey"
            columns: ["merged_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      matching_pools: {
        Row: {
          active: boolean
          cap_per_pledge: number
          cause_areas: Database["public"]["Enums"]["cause_area"][]
          created_at: string
          id: string
          name: string
          ratio: number
          remaining: number
          sponsor: string
          total: number
        }
        Insert: {
          active?: boolean
          cap_per_pledge: number
          cause_areas?: Database["public"]["Enums"]["cause_area"][]
          created_at?: string
          id?: string
          name: string
          ratio: number
          remaining: number
          sponsor?: string
          total: number
        }
        Update: {
          active?: boolean
          cap_per_pledge?: number
          cause_areas?: Database["public"]["Enums"]["cause_area"][]
          created_at?: string
          id?: string
          name?: string
          ratio?: number
          remaining?: number
          sponsor?: string
          total?: number
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          project_id: string | null
          read: boolean
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          body?: string
          created_at?: string
          id?: string
          project_id?: string | null
          read?: boolean
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          project_id?: string | null
          read?: boolean
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pledges: {
        Row: {
          amount: number
          charge: number
          created_at: string
          donor_id: string
          fee: number
          id: string
          matched_amount: number
          matching_pool_id: string | null
          method: Database["public"]["Enums"]["payment_method"]
          project_id: string
          region: string
          status: Database["public"]["Enums"]["pledge_status"]
          updated_at: string
        }
        Insert: {
          amount: number
          charge: number
          created_at?: string
          donor_id: string
          fee: number
          id?: string
          matched_amount?: number
          matching_pool_id?: string | null
          method: Database["public"]["Enums"]["payment_method"]
          project_id: string
          region: string
          status?: Database["public"]["Enums"]["pledge_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          charge?: number
          created_at?: string
          donor_id?: string
          fee?: number
          id?: string
          matched_amount?: number
          matching_pool_id?: string | null
          method?: Database["public"]["Enums"]["payment_method"]
          project_id?: string
          region?: string
          status?: Database["public"]["Enums"]["pledge_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pledges_donor_id_fkey"
            columns: ["donor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pledges_matching_pool_id_fkey"
            columns: ["matching_pool_id"]
            isOneToOne: false
            referencedRelation: "matching_pools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pledges_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          badges: Database["public"]["Enums"]["badge_kind"][]
          bio: string
          country: string | null
          handle: string
          id: string
          is_admin: boolean
          joined_at: string
          links: Json
          name: string
          reputation: number
          state: string | null
          verified_accounts: Json
        }
        Insert: {
          avatar_url?: string | null
          badges?: Database["public"]["Enums"]["badge_kind"][]
          bio?: string
          country?: string | null
          handle: string
          id: string
          is_admin?: boolean
          joined_at?: string
          links?: Json
          name?: string
          reputation?: number
          state?: string | null
          verified_accounts?: Json
        }
        Update: {
          avatar_url?: string | null
          badges?: Database["public"]["Enums"]["badge_kind"][]
          bio?: string
          country?: string | null
          handle?: string
          id?: string
          is_admin?: boolean
          joined_at?: string
          links?: Json
          name?: string
          reputation?: number
          state?: string | null
          verified_accounts?: Json
        }
        Relationships: []
      }
      project_drafts: {
        Row: {
          data: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          data: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          data?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_drafts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          project_id: string
          share: number
          source_project_ids: string[]
          user_id: string
        }
        Insert: {
          project_id: string
          share: number
          source_project_ids?: string[]
          user_id: string
        }
        Update: {
          project_id?: string
          share?: number
          source_project_ids?: string[]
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
            foreignKeyName: "project_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          approved_at: string | null
          budget_items: Json
          cause_area: Database["public"]["Enums"]["cause_area"]
          cover_image: string
          created_at: string
          creator_id: string
          deadline: string | null
          description: string
          duration_days: number
          goals: string
          id: string
          is_demo: boolean
          matching_pool_id: string | null
          merged_into: string | null
          milestones: Json
          partial_plan: string
          pitch: string
          progress_so_far: string
          report_deadline: string | null
          status: Database["public"]["Enums"]["project_status"]
          target: number
          title: string
          type: Database["public"]["Enums"]["project_type"]
        }
        Insert: {
          approved_at?: string | null
          budget_items?: Json
          cause_area: Database["public"]["Enums"]["cause_area"]
          cover_image?: string
          created_at?: string
          creator_id: string
          deadline?: string | null
          description?: string
          duration_days: number
          goals?: string
          id?: string
          is_demo?: boolean
          matching_pool_id?: string | null
          merged_into?: string | null
          milestones?: Json
          partial_plan?: string
          pitch?: string
          progress_so_far?: string
          report_deadline?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          target: number
          title: string
          type: Database["public"]["Enums"]["project_type"]
        }
        Update: {
          approved_at?: string | null
          budget_items?: Json
          cause_area?: Database["public"]["Enums"]["cause_area"]
          cover_image?: string
          created_at?: string
          creator_id?: string
          deadline?: string | null
          description?: string
          duration_days?: number
          goals?: string
          id?: string
          is_demo?: boolean
          matching_pool_id?: string | null
          merged_into?: string | null
          milestones?: Json
          partial_plan?: string
          pitch?: string
          progress_so_far?: string
          report_deadline?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          target?: number
          title?: string
          type?: Database["public"]["Enums"]["project_type"]
        }
        Relationships: [
          {
            foreignKeyName: "projects_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_matching_pool_id_fkey"
            columns: ["matching_pool_id"]
            isOneToOne: false
            referencedRelation: "matching_pools"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          asker_id: string
          created_at: string
          id: string
          project_id: string
          text: string
        }
        Insert: {
          answer?: string | null
          answered_at?: string | null
          asker_id: string
          created_at?: string
          id?: string
          project_id: string
          text: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          asker_id?: string
          created_at?: string
          id?: string
          project_id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_asker_id_fkey"
            columns: ["asker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          details: string
          id: string
          project_id: string
          reason: string
          reporter_id: string | null
          status: Database["public"]["Enums"]["report_status"]
        }
        Insert: {
          created_at?: string
          details?: string
          id?: string
          project_id: string
          reason: string
          reporter_id?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Update: {
          created_at?: string
          details?: string
          id?: string
          project_id?: string
          reason?: string
          reporter_id?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_projects: {
        Row: {
          created_at: string
          project_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          project_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      updates: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          project_id: string
          title: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          project_id: string
          title: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          project_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "updates_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "updates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_prefs: {
        Row: {
          causes: Database["public"]["Enums"]["cause_area"][]
          dark_mode: boolean
          interests: string[]
          linked_accounts: Json
          notification_prefs: Json
          onboarded: boolean
          reduced_motion: boolean
          role: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          causes?: Database["public"]["Enums"]["cause_area"][]
          dark_mode?: boolean
          interests?: string[]
          linked_accounts?: Json
          notification_prefs?: Json
          onboarded?: boolean
          reduced_motion?: boolean
          role?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          causes?: Database["public"]["Enums"]["cause_area"][]
          dark_mode?: boolean
          interests?: string[]
          linked_accounts?: Json
          notification_prefs?: Json
          onboarded?: boolean
          reduced_motion?: boolean
          role?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_cancel_all_pledges: {
        Args: { p_project_id: string; p_reason?: string }
        Returns: number
      }
      mark_conversation_read: {
        Args: { p_conversation: string }
        Returns: undefined
      }
      project_pledge_facts: {
        Args: { p_project_ids: string[] }
        Returns: {
          amount: number
          created_at: string
          donor_key: string
          matched_amount: number
          project_id: string
          region: string
          status: Database["public"]["Enums"]["pledge_status"]
        }[]
      }
      respond_to_merge: {
        Args: { p_accept: boolean; p_project_id: string; p_suggestion: string }
        Returns: string
      }
      suggest_merge: {
        Args: { p_project_ids: string[]; p_reason: string; p_title: string }
        Returns: string
      }
      withdraw_merge: {
        Args: { p_suggestion: string }
        Returns: undefined
      }
      start_conversation: {
        Args: { p_project_id: string }
        Returns: string
      }
      review_project: {
        Args: { p_decision: string; p_project_id: string }
        Returns: undefined
      }
      set_project_frozen: {
        Args: { p_frozen: boolean; p_project_id: string }
        Returns: undefined
      }
    }
    Enums: {
      badge_kind:
        | "verified_identity"
        | "first_project"
        | "delivered"
        | "endorsed"
        | "top_donor"
        | "on_time_reports"
      cause_area:
        | "technical-alignment"
        | "interpretability"
        | "evals"
        | "governance"
        | "field-building"
        | "upskilling"
        | "travel"
        | "compute"
        | "communications"
      compute_request_status: "submitted" | "matched" | "declined" | "fulfilled"
      fee_key: "card" | "mpesa" | "apple_pay" | "google_pay" | "platform"
      gpu_type: "A100 40GB" | "A100 80GB" | "H100 80GB" | "L4" | "RTX 4090"
      ledger_kind:
        | "pledge_created"
        | "pledge_reduced"
        | "pledge_cancelled"
        | "pledge_status_changed"
        | "match_committed"
        | "match_released"
        | "charge_attempted"
        | "charge_succeeded"
        | "charge_failed"
        | "refund"
        | "processing_fee"
        | "platform_fee"
        | "payout"
      notification_type:
        | "pledge_update"
        | "project_funded"
        | "project_not_funded"
        | "new_question"
        | "creator_update"
        | "deadline_reminder"
        | "region_needed"
        | "new_message"
        | "merge_suggested"
        | "merge_update"
      payment_method: "card" | "mpesa" | "apple_pay" | "google_pay"
      pledge_status:
        | "pending"
        | "needs_action"
        | "charged"
        | "cancelled"
        | "refunded"
      project_status: "draft" | "in_review" | "live" | "rejected" | "frozen" | "merged"
      project_type: "learning" | "travel" | "research" | "event" | "compute"
      report_status: "open" | "resolved" | "dismissed"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      badge_kind: [
        "verified_identity",
        "first_project",
        "delivered",
        "endorsed",
        "top_donor",
        "on_time_reports",
      ],
      cause_area: [
        "technical-alignment",
        "interpretability",
        "evals",
        "governance",
        "field-building",
        "upskilling",
        "travel",
        "compute",
        "communications",
      ],
      compute_request_status: ["submitted", "matched", "declined", "fulfilled"],
      fee_key: ["card", "mpesa", "apple_pay", "google_pay", "platform"],
      gpu_type: ["A100 40GB", "A100 80GB", "H100 80GB", "L4", "RTX 4090"],
      ledger_kind: [
        "pledge_created",
        "pledge_reduced",
        "pledge_cancelled",
        "pledge_status_changed",
        "match_committed",
        "match_released",
        "charge_attempted",
        "charge_succeeded",
        "charge_failed",
        "refund",
        "processing_fee",
        "platform_fee",
        "payout",
      ],
      notification_type: [
        "pledge_update",
        "project_funded",
        "project_not_funded",
        "new_question",
        "creator_update",
        "deadline_reminder",
        "region_needed",
        "new_message",
        "merge_suggested",
        "merge_update",
      ],
      payment_method: ["card", "mpesa", "apple_pay", "google_pay"],
      pledge_status: [
        "pending",
        "needs_action",
        "charged",
        "cancelled",
        "refunded",
      ],
      project_status: ["draft", "in_review", "live", "rejected", "frozen", "merged"],
      project_type: ["learning", "travel", "research", "event", "compute"],
      report_status: ["open", "resolved", "dismissed"],
    },
  },
} as const
