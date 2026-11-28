export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      diagnostics: {
        Row: { answers: Json; confidence: Json; created_at: string; email: string | null; id: string; notes: Json; share_id: string };
        Insert: { answers: Json; confidence?: Json; created_at?: string; email?: string | null; id?: string; notes?: Json; share_id?: string };
        Update: { answers?: Json; confidence?: Json; created_at?: string; email?: string | null; id?: string; notes?: Json; share_id?: string };
        Relationships: [];
      };
      profiles: {
        Row: { created_at: string; display_name: string | null; email: string | null; id: string; plan: string; stripe_customer_id: string | null; updated_at: string };
        Insert: { created_at?: string; display_name?: string | null; email?: string | null; id: string; plan?: string; stripe_customer_id?: string | null; updated_at?: string };
        Update: { created_at?: string; display_name?: string | null; email?: string | null; id?: string; plan?: string; stripe_customer_id?: string | null; updated_at?: string };
        Relationships: [];
      };
      workspace_members: {
        Row: { created_at: string; role: string; user_id: string; workspace_id: string };
        Insert: { created_at?: string; role: string; user_id: string; workspace_id: string };
        Update: { created_at?: string; role?: string; user_id?: string; workspace_id?: string };
        Relationships: [];
      };
      workspaces: {
        Row: { created_at: string; created_by: string; id: string; model: Json; name: string; schema_version: string; updated_at: string };
        Insert: { created_at?: string; created_by: string; id?: string; model: Json; name: string; schema_version: string; updated_at?: string };
        Update: { created_at?: string; created_by?: string; id?: string; model?: Json; name?: string; schema_version?: string; updated_at?: string };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      attach_diagnostic_email: { Args: { p_email: string; p_share_id: string }; Returns: boolean };
      get_diagnostic: {
        Args: { p_share_id: string };
        Returns: { answers: Json; confidence: Json; created_at: string; has_email: boolean; notes: Json; share_id: string }[];
      };
      join_waitlist: {
        Args: { p_email: string; p_source?: string };
        Returns: boolean;
      };
      submit_diagnostic: {
        Args: { p_answers: Json; p_confidence?: Json; p_email?: string; p_notes?: Json };
        Returns: { share_id: string }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
