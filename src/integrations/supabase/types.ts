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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      prop_admin: {
        Row: {
          claimed_at: string
          failed_attempts: number
          id: number
          iterations: number
          locked_until: string | null
          password_hash: string
          pin_hash: string
          salt: string
          updated_at: string
        }
        Insert: {
          claimed_at?: string
          failed_attempts?: number
          id?: number
          iterations: number
          locked_until?: string | null
          password_hash: string
          pin_hash: string
          salt: string
          updated_at?: string
        }
        Update: {
          claimed_at?: string
          failed_attempts?: number
          id?: number
          iterations?: number
          locked_until?: string | null
          password_hash?: string
          pin_hash?: string
          salt?: string
          updated_at?: string
        }
        Relationships: []
      }
      prop_admin_sessions: {
        Row: {
          created_at: string
          expires_at: string
          token_hash: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          token_hash?: string
        }
        Relationships: []
      }
      prop_design_code_frequency: {
        Row: {
          code: string
          marks: number
          refreshed_at: string
        }
        Insert: {
          code: string
          marks?: number
          refreshed_at?: string
        }
        Update: {
          code?: string
          marks?: number
          refreshed_at?: string
        }
        Relationships: []
      }
      prop_design_index: {
        Row: {
          codes: string[]
          indexed_at: string
          nice_classes: string[]
          owner_name: string | null
          serial_number: string
          status: string | null
          word_mark: string | null
        }
        Insert: {
          codes: string[]
          indexed_at?: string
          nice_classes?: string[]
          owner_name?: string | null
          serial_number: string
          status?: string | null
          word_mark?: string | null
        }
        Update: {
          codes?: string[]
          indexed_at?: string
          nice_classes?: string[]
          owner_name?: string | null
          serial_number?: string
          status?: string | null
          word_mark?: string | null
        }
        Relationships: []
      }
      prop_design_index_coverage: {
        Row: {
          classified: number
          marks: number
          nice_class: string
          refreshed_at: string
        }
        Insert: {
          classified?: number
          marks?: number
          nice_class: string
          refreshed_at?: string
        }
        Update: {
          classified?: number
          marks?: number
          nice_class?: string
          refreshed_at?: string
        }
        Relationships: []
      }
      prop_events: {
        Row: {
          at: string
          id: string
          kind: string
          term: string | null
        }
        Insert: {
          at?: string
          id?: string
          kind: string
          term?: string | null
        }
        Update: {
          at?: string
          id?: string
          kind?: string
          term?: string | null
        }
        Relationships: []
      }
      prop_logo_searches: {
        Row: {
          client_key: string | null
          comparisons: number
          id: string
          searched_at: string
        }
        Insert: {
          client_key?: string | null
          comparisons?: number
          id?: string
          searched_at?: string
        }
        Update: {
          client_key?: string | null
          comparisons?: number
          id?: string
          searched_at?: string
        }
        Relationships: []
      }
      prop_mark_owners: {
        Row: {
          city: string | null
          country: string | null
          entry_number: string
          legal_entity_type_code: string | null
          name: string | null
          party_type: string
          retrieved_at: string
          serial_number: string
          state: string | null
        }
        Insert: {
          city?: string | null
          country?: string | null
          entry_number: string
          legal_entity_type_code?: string | null
          name?: string | null
          party_type: string
          retrieved_at?: string
          serial_number: string
          state?: string | null
        }
        Update: {
          city?: string | null
          country?: string | null
          entry_number?: string
          legal_entity_type_code?: string | null
          name?: string | null
          party_type?: string
          retrieved_at?: string
          serial_number?: string
          state?: string | null
        }
        Relationships: []
      }
      prop_mark_statements: {
        Row: {
          ordinal: number
          retrieved_at: string
          serial_number: string
          statement_text: string | null
          type_code: string
        }
        Insert: {
          ordinal?: number
          retrieved_at?: string
          serial_number: string
          statement_text?: string | null
          type_code: string
        }
        Update: {
          ordinal?: number
          retrieved_at?: string
          serial_number?: string
          statement_text?: string | null
          type_code?: string
        }
        Relationships: []
      }
      prop_marks: {
        Row: {
          abandonment_date: string | null
          design_codes: string[]
          filing_date: string | null
          mark_drawing_code: string | null
          mark_squashed: string | null
          nice_classes: string[]
          owner_name: string | null
          principal_register_amended: boolean
          registration_date: string | null
          registration_number: string | null
          retrieved_at: string
          section_2f: boolean
          section_2f_in_part: boolean
          serial_number: string
          source_edition: string | null
          status_code: string | null
          supplemental_register: boolean
          supplemental_register_amended: boolean
          word_mark: string | null
        }
        Insert: {
          abandonment_date?: string | null
          design_codes?: string[]
          filing_date?: string | null
          mark_drawing_code?: string | null
          mark_squashed?: string | null
          nice_classes?: string[]
          owner_name?: string | null
          principal_register_amended?: boolean
          registration_date?: string | null
          registration_number?: string | null
          retrieved_at?: string
          section_2f?: boolean
          section_2f_in_part?: boolean
          serial_number: string
          source_edition?: string | null
          status_code?: string | null
          supplemental_register?: boolean
          supplemental_register_amended?: boolean
          word_mark?: string | null
        }
        Update: {
          abandonment_date?: string | null
          design_codes?: string[]
          filing_date?: string | null
          mark_drawing_code?: string | null
          mark_squashed?: string | null
          nice_classes?: string[]
          owner_name?: string | null
          principal_register_amended?: boolean
          registration_date?: string | null
          registration_number?: string | null
          retrieved_at?: string
          section_2f?: boolean
          section_2f_in_part?: boolean
          serial_number?: string
          source_edition?: string | null
          status_code?: string | null
          supplemental_register?: boolean
          supplemental_register_amended?: boolean
          word_mark?: string | null
        }
        Relationships: []
      }
      prop_push_keys: {
        Row: {
          created_at: string
          id: number
          origin: string | null
          sweep_token: string
          vapid_private: Json
          vapid_public: string
        }
        Insert: {
          created_at?: string
          id?: number
          origin?: string | null
          sweep_token?: string
          vapid_private: Json
          vapid_public: string
        }
        Update: {
          created_at?: string
          id?: number
          origin?: string | null
          sweep_token?: string
          vapid_private?: Json
          vapid_public?: string
        }
        Relationships: []
      }
      prop_push_subscriptions: {
        Row: {
          created_at: string
          endpoint: string
          failures: number
          last_push_at: string | null
        }
        Insert: {
          created_at?: string
          endpoint: string
          failures?: number
          last_push_at?: string | null
        }
        Update: {
          created_at?: string
          endpoint?: string
          failures?: number
          last_push_at?: string | null
        }
        Relationships: []
      }
      prop_saved_profiles: {
        Row: {
          asset_count: number
          display_name: string
          entity_id: string
          id: string
          saved_at: string
          user_id: string
        }
        Insert: {
          asset_count?: number
          display_name: string
          entity_id: string
          id?: string
          saved_at?: string
          user_id: string
        }
        Update: {
          asset_count?: number
          display_name?: string
          entity_id?: string
          id?: string
          saved_at?: string
          user_id?: string
        }
        Relationships: []
      }
      prop_shares: {
        Row: {
          code: string
          created_at: string
          path: string
        }
        Insert: {
          code: string
          created_at?: string
          path: string
        }
        Update: {
          code?: string
          created_at?: string
          path?: string
        }
        Relationships: []
      }
      prop_site_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      prop_watches: {
        Row: {
          change_note: string | null
          created_at: string
          endpoint: string
          fingerprint: string | null
          id: string
          kind: string
          label: string | null
          last_changed_at: string | null
          last_checked_at: string | null
          notified_at: string | null
          number: string
        }
        Insert: {
          change_note?: string | null
          created_at?: string
          endpoint: string
          fingerprint?: string | null
          id?: string
          kind: string
          label?: string | null
          last_changed_at?: string | null
          last_checked_at?: string | null
          notified_at?: string | null
          number: string
        }
        Update: {
          change_note?: string | null
          created_at?: string
          endpoint?: string
          fingerprint?: string | null
          id?: string
          kind?: string
          label?: string | null
          last_changed_at?: string | null
          last_checked_at?: string | null
          notified_at?: string | null
          number?: string
        }
        Relationships: [
          {
            foreignKeyName: "prop_watches_endpoint_fkey"
            columns: ["endpoint"]
            isOneToOne: false
            referencedRelation: "prop_push_subscriptions"
            referencedColumns: ["endpoint"]
          },
        ]
      }
    }
    Views: {
      prop_mark_current_owners: {
        Row: {
          city: string | null
          country: string | null
          legal_entity_type_code: string | null
          name: string | null
          party_type: string | null
          serial_number: string | null
          state: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      prop_admin_claim: {
        Args: {
          p_hours?: number
          p_iterations: number
          p_password_hash: string
          p_pin_hash: string
          p_salt: string
        }
        Returns: string
      }
      prop_admin_kdf: {
        Args: never
        Returns: {
          iterations: number
          salt: string
        }[]
      }
      prop_admin_mint_session: { Args: { p_hours: number }; Returns: string }
      prop_admin_rotate: {
        Args: {
          p_hours?: number
          p_iterations: number
          p_password_hash: string
          p_pin_hash: string
          p_salt: string
          p_token_hash: string
        }
        Returns: string
      }
      prop_admin_session_valid: {
        Args: { p_token_hash: string }
        Returns: boolean
      }
      prop_admin_sign_in: {
        Args: { p_hours?: number; p_password_hash: string; p_pin_hash: string }
        Returns: string
      }
      prop_admin_sign_out: {
        Args: { p_token_hash: string }
        Returns: undefined
      }
      prop_admin_state: {
        Args: never
        Returns: {
          claimed: boolean
          claimed_at: string
          locked_until: string
        }[]
      }
      prop_claim_logo_search: { Args: { p_client_key?: string }; Returns: Json }
      prop_create_share: { Args: { p_path?: string }; Returns: string }
      prop_endpoints_to_wake: {
        Args: { p_token: string }
        Returns: {
          endpoint: string
        }[]
      }
      prop_events_overview: { Args: { p_hours?: number }; Returns: Json }
      prop_logo_allowance_health: { Args: never; Returns: Json }
      prop_mark_extras_coverage: {
        Args: never
        Returns: {
          disclaiming_marks: number
          marks_with_owners: number
          oldest_retrieved_at: string
          owner_rows: number
          section_2f_statements: number
          statement_rows: number
        }[]
      }
      prop_marks_coverage: {
        Args: never
        Returns: {
          editions: string[]
          marks: number
          newest_retrieved_at: string
          oldest_retrieved_at: string
          section_2f: number
          supplemental: number
          with_design_codes: number
        }[]
      }
      prop_match_design_codes: {
        Args: {
          p_classes?: string[]
          p_codes: string[]
          p_limit?: number
          p_weights?: number[]
        }
        Returns: Json
      }
      prop_push_claim_keys: {
        Args: { p_origin?: string; p_private?: Json; p_public?: string }
        Returns: string
      }
      prop_push_result: {
        Args: {
          p_endpoint: string
          p_gone: boolean
          p_ok: boolean
          p_token: string
        }
        Returns: undefined
      }
      prop_record_event: {
        Args: { p_kind?: string; p_term?: string }
        Returns: undefined
      }
      prop_record_logo_comparisons: {
        Args: { p_client_key: string; p_comparisons: number }
        Returns: undefined
      }
      prop_refresh_design_code_frequency: { Args: never; Returns: number }
      prop_refresh_design_coverage: { Args: never; Returns: number }
      prop_resolve_share: { Args: { p_code?: string }; Returns: string }
      prop_sweep_context: {
        Args: { p_token: string }
        Returns: {
          origin: string
          vapid_private: Json
          vapid_public: string
        }[]
      }
      prop_sweep_tick: { Args: never; Returns: undefined }
      prop_watch_add: {
        Args: {
          p_endpoint: string
          p_fingerprint?: string
          p_kind: string
          p_label?: string
          p_number: string
        }
        Returns: string
      }
      prop_watch_checked: {
        Args: {
          p_fingerprint?: string
          p_id: string
          p_label?: string
          p_note?: string
          p_token: string
        }
        Returns: boolean
      }
      prop_watch_overview: { Args: never; Returns: Json }
      prop_watch_pending: {
        Args: { p_endpoint: string }
        Returns: {
          change_note: string
          kind: string
          label: string
          last_changed_at: string
          number: string
        }[]
      }
      prop_watch_remove: {
        Args: { p_endpoint: string; p_kind: string; p_number: string }
        Returns: boolean
      }
      prop_watches_due: {
        Args: { p_limit?: number; p_token: string }
        Returns: {
          endpoint: string
          fingerprint: string
          id: string
          kind: string
          label: string
          number: string
        }[]
      }
      prop_watches_for: {
        Args: { p_endpoint: string }
        Returns: {
          change_note: string
          created_at: string
          kind: string
          label: string
          last_changed_at: string
          last_checked_at: string
          number: string
        }[]
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
