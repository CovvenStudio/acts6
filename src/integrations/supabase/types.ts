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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      assets: {
        Row: {
          category: string
          id: string
          location: string
          name: string
          notes: string
          photo_url: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          id?: string
          location?: string
          name: string
          notes?: string
          photo_url?: string | null
        }
        Update: {
          category?: string
          id?: string
          location?: string
          name?: string
          notes?: string
          photo_url?: string | null
        }
        Relationships: []
      }
      assignments: {
        Row: {
          date: string
          function_id: string
          id: string
          member_id: string | null
          schedule_id: string
          service_id: string
          warning: string | null
        }
        ComputedFields: never
        Insert: {
          date: string
          function_id: string
          id?: string
          member_id?: string | null
          schedule_id: string
          service_id: string
          warning?: string | null
        }
        Update: {
          date?: string
          function_id?: string
          id?: string
          member_id?: string | null
          schedule_id?: string
          service_id?: string
          warning?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assignments_function_id_fkey"
            columns: ["function_id"]
            isOneToOne: false
            referencedRelation: "service_functions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance: {
        Row: {
          after_photos: string[]
          asset_id: string | null
          before_photos: string[]
          completed_at: string | null
          cost: number | null
          created_at: string
          description: string
          due_date: string | null
          id: string
          owner_id: string
          priority: string
          recurrence_months: number | null
          responsible_id: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          after_photos?: string[]
          asset_id?: string | null
          before_photos?: string[]
          completed_at?: string | null
          cost?: number | null
          created_at?: string
          description?: string
          due_date?: string | null
          id?: string
          owner_id: string
          priority?: string
          recurrence_months?: number | null
          responsible_id?: string | null
          status?: string
          title: string
        }
        Update: {
          after_photos?: string[]
          asset_id?: string | null
          before_photos?: string[]
          completed_at?: string | null
          cost?: number | null
          created_at?: string
          description?: string
          due_date?: string | null
          id?: string
          owner_id?: string
          priority?: string
          recurrence_months?: number | null
          responsible_id?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_responsible_id_fkey"
            columns: ["responsible_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          active: boolean
          created_at: string
          email: string
          function_ids: string[]
          id: string
          link_rule: string | null
          linked_member_id: string | null
          monthly_limit: number | null
          name: string
          phone: string
          photo_url: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          function_ids?: string[]
          id?: string
          link_rule?: string | null
          linked_member_id?: string | null
          monthly_limit?: number | null
          name: string
          phone?: string
          photo_url?: string | null
          user_id?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          function_ids?: string[]
          id?: string
          link_rule?: string | null
          linked_member_id?: string | null
          monthly_limit?: number | null
          name?: string
          phone?: string
          photo_url?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_linked_member_id_fkey"
            columns: ["linked_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          message: string
          read: boolean
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message?: string
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          name: string
          phone: string
          photo_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          name?: string
          phone?: string
          photo_url?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          phone?: string
          photo_url?: string | null
        }
        Relationships: []
      }
      schedules: {
        Row: {
          created_at: string
          id: string
          month: string
          public_enabled: boolean
          public_token: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          month: string
          public_enabled?: boolean
          public_token?: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          month?: string
          public_enabled?: boolean
          public_token?: string
          status?: string
        }
        Relationships: []
      }
      service_functions: {
        Row: {
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          active: boolean
          demands: NonNullable<Json>
          event_date: string | null
          id: string
          name: string
          time: string
          weekday: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          demands?: NonNullable<Json>
          event_date?: string | null
          id?: string
          name: string
          time?: string
          weekday?: number | null
        }
        Update: {
          active?: boolean
          demands?: NonNullable<Json>
          event_date?: string | null
          id?: string
          name?: string
          time?: string
          weekday?: number | null
        }
        Relationships: []
      }
      swap_requests: {
        Row: {
          assignment_id: string
          created_at: string
          id: string
          reason: string
          requester_id: string
          status: string
          volunteer_id: string | null
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          created_at?: string
          id?: string
          reason?: string
          requester_id: string
          status?: string
          volunteer_id?: string | null
        }
        Update: {
          assignment_id?: string
          created_at?: string
          id?: string
          reason?: string
          requester_id?: string
          status?: string
          volunteer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "swap_requests_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "swap_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "swap_requests_volunteer_id_fkey"
            columns: ["volunteer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      unavailability: {
        Row: {
          date: string
          id: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          date: string
          id?: string
          reason?: string
          user_id: string
        }
        Update: {
          date?: string
          id?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unavailability_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_member: { Args: Record<PropertyKey, never>; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "member"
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
      app_role: ["admin", "member"],
    },
  },
} as const
