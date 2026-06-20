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
      achievements: {
        Row: {
          badge_description: string | null
          badge_key: string
          badge_name: string
          barber_id: string
          barbershop_id: string
          color: string | null
          earned_at: string
          icon_name: string | null
          id: string
          paid_at: string | null
          paid_cash_flow_id: string | null
          prize_amount: number
          xp_reward: number
        }
        Insert: {
          badge_description?: string | null
          badge_key: string
          badge_name: string
          barber_id: string
          barbershop_id: string
          color?: string | null
          earned_at?: string
          icon_name?: string | null
          id?: string
          paid_at?: string | null
          paid_cash_flow_id?: string | null
          prize_amount?: number
          xp_reward?: number
        }
        Update: {
          badge_description?: string | null
          badge_key?: string
          badge_name?: string
          barber_id?: string
          barbershop_id?: string
          color?: string | null
          earned_at?: string
          icon_name?: string | null
          id?: string
          paid_at?: string | null
          paid_cash_flow_id?: string | null
          prize_amount?: number
          xp_reward?: number
        }
        Relationships: []
      }
      barbers: {
        Row: {
          active: boolean
          avatar_color: string | null
          barbershop_id: string
          commission_pct: number
          commission_rates: Json
          created_at: string
          id: string
          name: string
          phone: string | null
          profile_id: string | null
          specialty: string | null
        }
        Insert: {
          active?: boolean
          avatar_color?: string | null
          barbershop_id: string
          commission_pct?: number
          commission_rates?: Json
          created_at?: string
          id?: string
          name: string
          phone?: string | null
          profile_id?: string | null
          specialty?: string | null
        }
        Update: {
          active?: boolean
          avatar_color?: string | null
          barbershop_id?: string
          commission_pct?: number
          commission_rates?: Json
          created_at?: string
          id?: string
          name?: string
          phone?: string | null
          profile_id?: string | null
          specialty?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "barbers_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      barbershops: {
        Row: {
          address: Json | null
          created_at: string
          id: string
          logo_url: string | null
          name: string
          owner_id: string
          phone: string | null
          plan: string
          segment: string
          settings: Json | null
          updated_at: string
        }
        Insert: {
          address?: Json | null
          created_at?: string
          id?: string
          logo_url?: string | null
          name: string
          owner_id: string
          phone?: string | null
          plan?: string
          segment?: string
          settings?: Json | null
          updated_at?: string
        }
        Update: {
          address?: Json | null
          created_at?: string
          id?: string
          logo_url?: string | null
          name?: string
          owner_id?: string
          phone?: string | null
          plan?: string
          segment?: string
          settings?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      cash_flow: {
        Row: {
          amount: number
          barbershop_id: string
          category: string | null
          closed_at: string | null
          created_at: string
          created_by: string | null
          date: string
          description: string | null
          id: string
          type: string
        }
        Insert: {
          amount: number
          barbershop_id: string
          category?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          date?: string
          description?: string | null
          id?: string
          type: string
        }
        Update: {
          amount?: number
          barbershop_id?: string
          category?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          date?: string
          description?: string | null
          id?: string
          type?: string
        }
        Relationships: []
      }
      commissions: {
        Row: {
          barber_id: string
          barbershop_id: string
          commission_pct: number
          commission_value: number
          created_at: string
          gross_value: number
          id: string
          paid: boolean
          paid_at: string | null
          period_month: string
          transaction_id: string
        }
        Insert: {
          barber_id: string
          barbershop_id: string
          commission_pct: number
          commission_value: number
          created_at?: string
          gross_value: number
          id?: string
          paid?: boolean
          paid_at?: string | null
          period_month: string
          transaction_id: string
        }
        Update: {
          barber_id?: string
          barbershop_id?: string
          commission_pct?: number
          commission_value?: number
          created_at?: string
          gross_value?: number
          id?: string
          paid?: boolean
          paid_at?: string | null
          period_month?: string
          transaction_id?: string
        }
        Relationships: []
      }
      goals: {
        Row: {
          barber_id: string | null
          barbershop_id: string
          bonus_amount: number
          created_at: string
          current_value: number
          id: string
          metric_type_id: string | null
          period_end: string
          period_start: string
          target_amount: number
          title: string | null
          type: string
        }
        Insert: {
          barber_id?: string | null
          barbershop_id: string
          bonus_amount?: number
          created_at?: string
          current_value?: number
          id?: string
          metric_type_id?: string | null
          period_end: string
          period_start: string
          target_amount: number
          title?: string | null
          type?: string
        }
        Update: {
          barber_id?: string | null
          barbershop_id?: string
          bonus_amount?: number
          created_at?: string
          current_value?: number
          id?: string
          metric_type_id?: string | null
          period_end?: string
          period_start?: string
          target_amount?: number
          title?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_barber_id_fkey"
            columns: ["barber_id"]
            isOneToOne: false
            referencedRelation: "barbers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      metric_types: {
        Row: {
          active: boolean
          barbershop_id: string
          created_at: string
          icon: string | null
          id: string
          key: string
          name: string
          sort_order: number
          unit: string
        }
        Insert: {
          active?: boolean
          barbershop_id: string
          created_at?: string
          icon?: string | null
          id?: string
          key: string
          name: string
          sort_order?: number
          unit?: string
        }
        Update: {
          active?: boolean
          barbershop_id?: string
          created_at?: string
          icon?: string | null
          id?: string
          key?: string
          name?: string
          sort_order?: number
          unit?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          barbershop_id: string
          body: string | null
          created_at: string
          data: Json | null
          id: string
          read: boolean
          title: string
          type: string
          user_id: string
        }
        Insert: {
          barbershop_id: string
          body?: string | null
          created_at?: string
          data?: Json | null
          id?: string
          read?: boolean
          title: string
          type: string
          user_id: string
        }
        Update: {
          barbershop_id?: string
          body?: string | null
          created_at?: string
          data?: Json | null
          id?: string
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      personal_cash_flow: {
        Row: {
          amount: number
          barbershop_id: string
          category: string | null
          created_at: string
          date: string
          description: string | null
          id: string
          type: string
          user_id: string
        }
        Insert: {
          amount: number
          barbershop_id: string
          category?: string | null
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          barbershop_id?: string
          category?: string | null
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_color: string | null
          avatar_url: string | null
          barbershop_id: string | null
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          role: string
          updated_at: string
        }
        Insert: {
          avatar_color?: string | null
          avatar_url?: string | null
          barbershop_id?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_color?: string | null
          avatar_url?: string | null
          barbershop_id?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      service_types: {
        Row: {
          active: boolean
          barbershop_id: string
          created_at: string
          default_price: number
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          active?: boolean
          barbershop_id: string
          created_at?: string
          default_price?: number
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          barbershop_id?: string
          created_at?: string
          default_price?: number
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      streaks: {
        Row: {
          barber_id: string
          barbershop_id: string
          current_streak: number
          id: string
          last_service_date: string | null
          longest_streak: number
          updated_at: string
        }
        Insert: {
          barber_id: string
          barbershop_id: string
          current_streak?: number
          id?: string
          last_service_date?: string | null
          longest_streak?: number
          updated_at?: string
        }
        Update: {
          barber_id?: string
          barbershop_id?: string
          current_streak?: number
          id?: string
          last_service_date?: string | null
          longest_streak?: number
          updated_at?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          barber_id: string
          barbershop_id: string
          cash_flow_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          metric_type_id: string | null
          occurred_at: string
          payment_method: string
          service_name: string | null
        }
        Insert: {
          amount: number
          barber_id: string
          barbershop_id: string
          cash_flow_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          metric_type_id?: string | null
          occurred_at?: string
          payment_method?: string
          service_name?: string | null
        }
        Update: {
          amount?: number
          barber_id?: string
          barbershop_id?: string
          cash_flow_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          metric_type_id?: string | null
          occurred_at?: string
          payment_method?: string
          service_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_barber_id_fkey"
            columns: ["barber_id"]
            isOneToOne: false
            referencedRelation: "barbers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_metric_type_id_fkey"
            columns: ["metric_type_id"]
            isOneToOne: false
            referencedRelation: "metric_types"
            referencedColumns: ["id"]
          },
        ]
      }
      xp_ledger: {
        Row: {
          amount: number
          barber_id: string
          barbershop_id: string
          created_at: string
          id: string
          reason: string
          reference_id: string | null
        }
        Insert: {
          amount: number
          barber_id: string
          barbershop_id: string
          created_at?: string
          id?: string
          reason: string
          reference_id?: string | null
        }
        Update: {
          amount?: number
          barber_id?: string
          barbershop_id?: string
          created_at?: string
          id?: string
          reason?: string
          reference_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      barber_levels: {
        Row: {
          barber_id: string | null
          barbershop_id: string | null
          level_name: string | null
          level_number: number | null
          total_xp: number | null
          xp_to_next: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      check_achievements: {
        Args: { p_barber_id: string; p_barbershop_id: string }
        Returns: undefined
      }
      close_cashflow_day: {
        Args: { p_barber_id: string; p_date: string; p_shop: string }
        Returns: number
      }
      get_cash_reconciliation: {
        Args: { p_date: string; p_shop: string }
        Returns: Json
      }
      get_dashboard_barber: { Args: { p_barber_id: string }; Returns: Json }
      get_dashboard_owner: { Args: { p_barbershop_id: string }; Returns: Json }
      get_ranking: {
        Args: { p_barbershop_id: string; p_period?: string }
        Returns: {
          avatar_color: string
          barber_id: string
          name: string
          rank_position: number
          total_revenue: number
        }[]
      }
      is_barbershop_manager: {
        Args: { _shop: string; _user: string }
        Returns: boolean
      }
      is_barbershop_member: {
        Args: { _shop: string; _user: string }
        Returns: boolean
      }
      is_barbershop_owner: {
        Args: { _shop: string; _user: string }
        Returns: boolean
      }
      mark_achievement_paid: { Args: { p_ach_id: string }; Returns: string }
      seed_default_metric_types: {
        Args: { p_shop: string }
        Returns: undefined
      }
      sync_revenue_goals_for_period: {
        Args: { p_barber_id: string; p_barbershop_id: string; p_day: string }
        Returns: undefined
      }
      unaccent_safe: { Args: { t: string }; Returns: string }
      unmark_achievement_paid: {
        Args: { p_ach_id: string }
        Returns: undefined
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
  public: {
    Enums: {},
  },
} as const
