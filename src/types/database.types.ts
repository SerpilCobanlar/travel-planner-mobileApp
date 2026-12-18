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
      airlines: {
        Row: {
          country_code: string | null
          iata: string
          icao: string | null
          id: string
          name: string
          name_tr: string | null
          search: string
          synced_at: string
        }
        Insert: {
          country_code?: string | null
          iata: string
          icao?: string | null
          id: string
          name: string
          name_tr?: string | null
          search: string
          synced_at?: string
        }
        Update: {
          country_code?: string | null
          iata?: string
          icao?: string | null
          id?: string
          name?: string
          name_tr?: string | null
          search?: string
          synced_at?: string
        }
        Relationships: []
      }
      airports: {
        Row: {
          city: string | null
          country_code: string | null
          iata: string
          icao: string | null
          latitude: number
          longitude: number
          name: string
          search: string
          size: number
          synced_at: string
        }
        Insert: {
          city?: string | null
          country_code?: string | null
          iata: string
          icao?: string | null
          latitude: number
          longitude: number
          name: string
          search: string
          size?: number
          synced_at?: string
        }
        Update: {
          city?: string | null
          country_code?: string | null
          iata?: string
          icao?: string | null
          latitude?: number
          longitude?: number
          name?: string
          search?: string
          size?: number
          synced_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          id: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          id: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          id?: string
          username?: string
        }
        Relationships: []
      }
      trip_attachments: {
        Row: {
          created_at: string
          file_name: string
          id: string
          item_id: string | null
          kind: string
          mime_type: string
          size_bytes: number
          storage_path: string
          trip_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          item_id?: string | null
          kind: string
          mime_type: string
          size_bytes: number
          storage_path: string
          trip_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          item_id?: string | null
          kind?: string
          mime_type?: string
          size_bytes?: number
          storage_path?: string
          trip_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_attachments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "trip_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_attachments_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_checklist_items: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string | null
          done_by: string | null
          id: string
          is_done: boolean
          is_private: boolean
          kind: string
          sort_order: number
          text: string
          trip_id: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          done_by?: string | null
          id?: string
          is_done?: boolean
          is_private?: boolean
          kind: string
          sort_order?: number
          text: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          done_by?: string | null
          id?: string
          is_done?: boolean
          is_private?: boolean
          kind?: string
          sort_order?: number
          text?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_checklist_items_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_checklist_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_checklist_items_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_checklist_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_days: {
        Row: {
          created_at: string
          day_date: string
          day_number: number
          id: string
          mode: string
          notes: string | null
          start_time: string | null
          title: string | null
          travel_mode: string
          trip_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          day_date: string
          day_number: number
          id?: string
          mode?: string
          notes?: string | null
          start_time?: string | null
          title?: string | null
          travel_mode?: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          day_date?: string
          day_number?: number
          id?: string
          mode?: string
          notes?: string | null
          start_time?: string | null
          title?: string | null
          travel_mode?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_days_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_invite_links: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          id: string
          role: string
          token: string
          trip_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          role: string
          token?: string
          trip_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          role?: string
          token?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_invite_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_invite_links_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_invitations: {
        Row: {
          created_at: string
          id: string
          invited_by: string
          invitee_id: string
          role: string
          trip_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          invited_by: string
          invitee_id: string
          role: string
          trip_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_by?: string
          invitee_id?: string
          role?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_invitations_invitee_id_fkey"
            columns: ["invitee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_invitations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_item_secrets: {
        Row: {
          fields: Json
          item_id: string
          trip_id: string
          updated_at: string
        }
        Insert: {
          fields?: Json
          item_id: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          fields?: Json
          item_id?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_item_secrets_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "trip_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_item_secrets_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_items: {
        Row: {
          cost: number | null
          created_at: string
          created_by: string | null
          currency: string | null
          details: Json
          duration_minutes: number | null
          end_at: string | null
          id: string
          is_private: boolean
          latitude: number | null
          longitude: number | null
          notes: string | null
          sort_order: number
          start_at: string | null
          title: string
          trip_day_id: string | null
          trip_id: string
          type: string
          updated_at: string
        }
        Insert: {
          cost?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          details?: Json
          duration_minutes?: number | null
          end_at?: string | null
          id?: string
          is_private?: boolean
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          sort_order?: number
          start_at?: string | null
          title: string
          trip_day_id?: string | null
          trip_id: string
          type: string
          updated_at?: string
        }
        Update: {
          cost?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          details?: Json
          duration_minutes?: number | null
          end_at?: string | null
          id?: string
          is_private?: boolean
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          sort_order?: number
          start_at?: string | null
          title?: string
          trip_day_id?: string | null
          trip_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_items_trip_day_id_trip_id_fkey"
            columns: ["trip_day_id", "trip_id"]
            isOneToOne: false
            referencedRelation: "trip_days"
            referencedColumns: ["id", "trip_id"]
          },
          {
            foreignKeyName: "trip_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_members: {
        Row: {
          created_at: string
          invite_link_id: string | null
          role: string
          trip_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          invite_link_id?: string | null
          role: string
          trip_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          invite_link_id?: string | null
          role?: string
          trip_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_members_invite_link_id_fkey"
            columns: ["invite_link_id"]
            isOneToOne: false
            referencedRelation: "trip_invite_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_members_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          cover: Json | null
          created_at: string | null
          description: string | null
          destination_country: string | null
          destination_lat: number | null
          destination_lng: number | null
          destination_name: string | null
          end_date: string
          id: string
          is_public: boolean | null
          owner_id: string
          start_date: string
          title: string
          updated_at: string
        }
        Insert: {
          cover?: Json | null
          created_at?: string | null
          description?: string | null
          destination_country?: string | null
          destination_lat?: number | null
          destination_lng?: number | null
          destination_name?: string | null
          end_date: string
          id?: string
          is_public?: boolean | null
          owner_id: string
          start_date: string
          title: string
          updated_at?: string
        }
        Update: {
          cover?: Json | null
          created_at?: string | null
          description?: string | null
          destination_country?: string | null
          destination_lat?: number | null
          destination_lng?: number | null
          destination_name?: string | null
          end_date?: string
          id?: string
          is_public?: boolean | null
          owner_id?: string
          start_date?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trips_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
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
      accept_trip_invitation: { Args: { invitation_id: string }; Returns: string }
      delete_my_account: { Args: never; Returns: undefined }
      get_trip_invite_link: {
        Args: { link_token: string }
        Returns: {
          already_member: boolean
          destination_name: string | null
          end_date: string
          expired: boolean
          owner_username: string
          role: string
          start_date: string
          trip_id: string
          trip_title: string
        }[]
      }
      get_trip_member_role: { Args: { trip_uuid: string }; Returns: string }
      is_trip_member: {
        Args: { trip_uuid: string; user_uuid: string }
        Returns: boolean
      }
      is_trip_public: { Args: { trip_uuid: string }; Returns: boolean }
      join_trip_by_link: { Args: { link_token: string }; Returns: string }
      list_my_trip_invitations: {
        Args: never
        Returns: {
          created_at: string
          end_date: string
          id: string
          invited_by_username: string
          role: string
          start_date: string
          trip_id: string
          trip_title: string
        }[]
      }
      search_airlines: {
        Args: { max_results?: number; q: string }
        Returns: Database["public"]["Tables"]["airlines"]["Row"][]
        SetofOptions: {
          from: "*"
          to: "airlines"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_airports: {
        Args: { max_results?: number; q: string }
        Returns: Database["public"]["Tables"]["airports"]["Row"][]
        SetofOptions: {
          from: "*"
          to: "airports"
          isOneToOne: false
          isSetofReturn: true
        }
      }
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
