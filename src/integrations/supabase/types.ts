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
      access_codes: {
        Row: {
          batch_id: string | null
          code_hash: string
          created_at: string
          created_by_admin_id: string | null
          enc_code: string | null
          expires_at: string | null
          id: string
          masked_code: string
          note: string
          plan_id: string
          purchased_order_id: string | null
          status: string
          used_at: string | null
          used_by_customer_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          code_hash: string
          created_at?: string
          created_by_admin_id?: string | null
          enc_code?: string | null
          expires_at?: string | null
          id?: string
          masked_code: string
          note?: string
          plan_id: string
          purchased_order_id?: string | null
          status?: string
          used_at?: string | null
          used_by_customer_id?: string | null
        }
        Update: {
          batch_id?: string | null
          code_hash?: string
          created_at?: string
          created_by_admin_id?: string | null
          enc_code?: string | null
          expires_at?: string | null
          id?: string
          masked_code?: string
          note?: string
          plan_id?: string
          purchased_order_id?: string | null
          status?: string
          used_at?: string | null
          used_by_customer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "access_codes_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "reseller_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_codes_used_by_customer_id_fkey"
            columns: ["used_by_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit_logs: {
        Row: {
          action: string
          admin_email: string | null
          admin_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          safe_metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_email?: string | null
          admin_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          safe_metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          admin_email?: string | null
          admin_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          safe_metadata?: NonNullable<Json>
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          customer_id: string
          enc_key: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          enc_key?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          enc_key?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      balance_ledger: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          creator_market_order_id: string | null
          customer_id: string
          id: string
          jaspay_order_id: string | null
          kind: string
          order_id: string | null
          ppob_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          creator_market_order_id?: string | null
          customer_id: string
          id?: string
          jaspay_order_id?: string | null
          kind: string
          order_id?: string | null
          ppob_order_id?: string | null
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          creator_market_order_id?: string | null
          customer_id?: string
          id?: string
          jaspay_order_id?: string | null
          kind?: string
          order_id?: string | null
          ppob_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "balance_ledger_creator_market_order_id_fkey"
            columns: ["creator_market_order_id"]
            isOneToOne: false
            referencedRelation: "creator_market_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "balance_ledger_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "balance_ledger_jaspay_order_id_fkey"
            columns: ["jaspay_order_id"]
            isOneToOne: false
            referencedRelation: "jaspay_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "balance_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "balance_ledger_ppob_order_id_fkey"
            columns: ["ppob_order_id"]
            isOneToOne: false
            referencedRelation: "ppob_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_links: {
        Row: {
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          title: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          title: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      creator_market_audit_logs: {
        Row: {
          action: string
          actor_customer_id: string | null
          admin_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          safe_metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_customer_id?: string | null
          admin_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          safe_metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_customer_id?: string | null
          admin_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          safe_metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "creator_market_audit_logs_actor_customer_id_fkey"
            columns: ["actor_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_market_download_logs: {
        Row: {
          action: string
          buyer_id: string
          created_at: string
          deliverable_id: string
          entitlement_id: string
          id: string
          ip_hash: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          buyer_id: string
          created_at?: string
          deliverable_id: string
          entitlement_id: string
          id?: string
          ip_hash?: string | null
        }
        Update: {
          action?: string
          buyer_id?: string
          created_at?: string
          deliverable_id?: string
          entitlement_id?: string
          id?: string
          ip_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creator_market_download_logs_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_market_download_logs_deliverable_id_fkey"
            columns: ["deliverable_id"]
            isOneToOne: false
            referencedRelation: "creator_product_deliverables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_market_download_logs_entitlement_id_fkey"
            columns: ["entitlement_id"]
            isOneToOne: false
            referencedRelation: "creator_market_entitlements"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_market_entitlements: {
        Row: {
          buyer_id: string
          granted_at: string
          id: string
          order_item_id: string
          product_id: string
          revoked_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          granted_at?: string
          id?: string
          order_item_id: string
          product_id: string
          revoked_at?: string | null
          status?: string
        }
        Update: {
          buyer_id?: string
          granted_at?: string
          id?: string
          order_item_id?: string
          product_id?: string
          revoked_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_market_entitlements_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_market_entitlements_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "creator_market_order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_market_entitlements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "creator_products"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_market_moderation: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          feedback: string | null
          id: string
          product_id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          feedback?: string | null
          id?: string
          product_id: string
          reason?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          feedback?: string | null
          id?: string
          product_id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creator_market_moderation_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "creator_products"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_market_order_items: {
        Row: {
          created_at: string
          creator_amount: number
          creator_id: string
          creator_share_percent: number
          id: string
          order_id: string
          platform_amount: number
          price_snapshot: number
          product_id: string
          title_snapshot: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_amount: number
          creator_id: string
          creator_share_percent: number
          id?: string
          order_id: string
          platform_amount: number
          price_snapshot: number
          product_id: string
          title_snapshot: string
        }
        Update: {
          created_at?: string
          creator_amount?: number
          creator_id?: string
          creator_share_percent?: number
          id?: string
          order_id?: string
          platform_amount?: number
          price_snapshot?: number
          product_id?: string
          title_snapshot?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_market_order_items_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_market_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "creator_market_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_market_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "creator_products"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_market_orders: {
        Row: {
          buyer_id: string
          created_at: string
          currency: string
          expires_at: string | null
          id: string
          idempotency_key: string
          order_code: string
          paid_at: string | null
          payment_method: string
          provider: string
          provider_order_id: string | null
          qris_image: string | null
          qris_url: string | null
          status: string
          subtotal: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          idempotency_key: string
          order_code: string
          paid_at?: string | null
          payment_method?: string
          provider?: string
          provider_order_id?: string | null
          qris_image?: string | null
          qris_url?: string | null
          status?: string
          subtotal: number
          total: number
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          idempotency_key?: string
          order_code?: string
          paid_at?: string | null
          payment_method?: string
          provider?: string
          provider_order_id?: string | null
          qris_image?: string | null
          qris_url?: string | null
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_market_orders_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_market_payments: {
        Row: {
          event_status: string | null
          id: string
          order_id: string
          payload_safe: NonNullable<Json>
          processed_at: string | null
          provider: string
          provider_payment_id: string | null
          received_at: string
          signature_valid: boolean | null
          source: string
        }
        ComputedFields: never
        Insert: {
          event_status?: string | null
          id?: string
          order_id: string
          payload_safe?: NonNullable<Json>
          processed_at?: string | null
          provider: string
          provider_payment_id?: string | null
          received_at?: string
          signature_valid?: boolean | null
          source: string
        }
        Update: {
          event_status?: string | null
          id?: string
          order_id?: string
          payload_safe?: NonNullable<Json>
          processed_at?: string | null
          provider?: string
          provider_payment_id?: string | null
          received_at?: string
          signature_valid?: boolean | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_market_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "creator_market_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_market_refunds: {
        Row: {
          admin_id: string | null
          amount: number
          created_at: string
          id: string
          order_id: string
          reason: string
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          amount: number
          created_at?: string
          id?: string
          order_id: string
          reason: string
          status?: string
        }
        Update: {
          admin_id?: string | null
          amount?: number
          created_at?: string
          id?: string
          order_id?: string
          reason?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_market_refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "creator_market_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_market_revenue_shares: {
        Row: {
          creator_amount: number
          creator_id: string
          gross_amount: number
          id: string
          ledger_id: string | null
          order_item_id: string
          platform_amount: number
          reversed_at: string | null
          settled_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          creator_amount: number
          creator_id: string
          gross_amount: number
          id?: string
          ledger_id?: string | null
          order_item_id: string
          platform_amount: number
          reversed_at?: string | null
          settled_at?: string
          status?: string
        }
        Update: {
          creator_amount?: number
          creator_id?: string
          gross_amount?: number
          id?: string
          ledger_id?: string | null
          order_item_id?: string
          platform_amount?: number
          reversed_at?: string | null
          settled_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_market_revenue_shares_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_market_revenue_shares_ledger_id_fkey"
            columns: ["ledger_id"]
            isOneToOne: false
            referencedRelation: "balance_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_market_revenue_shares_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "creator_market_order_items"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_product_categories: {
        Row: {
          created_at: string
          description: string
          display_order: number
          id: string
          is_active: boolean
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          description?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
        }
        Relationships: []
      }
      creator_product_deliverables: {
        Row: {
          created_at: string
          external_url: string | null
          file_name: string | null
          id: string
          kind: string
          mime_type: string | null
          product_id: string
          size_bytes: number | null
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_url?: string | null
          file_name?: string | null
          id?: string
          kind: string
          mime_type?: string | null
          product_id: string
          size_bytes?: number | null
          storage_path?: string | null
        }
        Update: {
          created_at?: string
          external_url?: string | null
          file_name?: string | null
          id?: string
          kind?: string
          mime_type?: string | null
          product_id?: string
          size_bytes?: number | null
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creator_product_deliverables_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "creator_products"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_product_previews: {
        Row: {
          created_at: string
          display_order: number
          id: string
          mime_type: string
          product_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          mime_type: string
          product_id: string
          storage_path: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          mime_type?: string
          product_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_product_previews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "creator_products"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_product_reports: {
        Row: {
          created_at: string
          id: string
          product_id: string
          reason: string
          reporter_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          reason: string
          reporter_id?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          reason?: string
          reporter_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_product_reports_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "creator_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_product_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_product_reviews: {
        Row: {
          buyer_id: string
          comment: string
          created_at: string
          id: string
          product_id: string
          rating: number
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          comment?: string
          created_at?: string
          id?: string
          product_id: string
          rating: number
        }
        Update: {
          buyer_id?: string
          comment?: string
          created_at?: string
          id?: string
          product_id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "creator_product_reviews_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "creator_products"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_products: {
        Row: {
          archived_at: string | null
          category_id: string
          compatibility: string
          cover_path: string | null
          created_at: string
          creator_id: string
          currency: string
          description: string
          id: string
          install_guide: string
          price: number
          published_at: string | null
          slug: string
          status: string
          submitted_at: string | null
          tags: string[]
          thumbnail_path: string | null
          title: string
          updated_at: string
          version: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category_id: string
          compatibility?: string
          cover_path?: string | null
          created_at?: string
          creator_id: string
          currency?: string
          description: string
          id?: string
          install_guide?: string
          price: number
          published_at?: string | null
          slug: string
          status?: string
          submitted_at?: string | null
          tags?: string[]
          thumbnail_path?: string | null
          title: string
          updated_at?: string
          version?: string
          video_url?: string | null
        }
        Update: {
          archived_at?: string | null
          category_id?: string
          compatibility?: string
          cover_path?: string | null
          created_at?: string
          creator_id?: string
          currency?: string
          description?: string
          id?: string
          install_guide?: string
          price?: number
          published_at?: string | null
          slug?: string
          status?: string
          submitted_at?: string | null
          tags?: string[]
          thumbnail_path?: string | null
          title?: string
          updated_at?: string
          version?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creator_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "creator_product_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_products_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          auth_user_id: string | null
          balance: number
          created_at: string
          creator_slug: string | null
          display_name: string
          email: string | null
          email_verified_at: string | null
          icon_url: string
          id: string
          last_seen_at: string
          recovery_hash: string | null
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          balance?: number
          created_at?: string
          creator_slug?: string | null
          display_name?: string
          email?: string | null
          email_verified_at?: string | null
          icon_url?: string
          id?: string
          last_seen_at?: string
          recovery_hash?: string | null
          token_hash: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          balance?: number
          created_at?: string
          creator_slug?: string | null
          display_name?: string
          email?: string | null
          email_verified_at?: string | null
          icon_url?: string
          id?: string
          last_seen_at?: string
          recovery_hash?: string | null
          token_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      google_play_entitlements: {
        Row: {
          account_id: string
          customer_id: string
          expires_at: string | null
          membership_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          customer_id: string
          expires_at?: string | null
          membership_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          customer_id?: string
          expires_at?: string | null
          membership_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_play_entitlements_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "google_play_entitlements_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "reseller_memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      google_play_purchase_history: {
        Row: {
          created_at: string
          customer_id: string
          event_key: string
          expires_at: string
          id: string
          source: string
          state: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          event_key: string
          expires_at: string
          id?: string
          source: string
          state: string
          token_hash: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          event_key?: string
          expires_at?: string
          id?: string
          source?: string
          state?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_play_purchase_history_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "google_play_purchase_history_token_hash_fkey"
            columns: ["token_hash"]
            isOneToOne: false
            referencedRelation: "google_play_purchases"
            referencedColumns: ["token_hash"]
          },
        ]
      }
      google_play_purchases: {
        Row: {
          active: boolean
          base_plan_id: string
          created_at: string
          customer_id: string
          encrypted_token: string
          expires_at: string
          linked_token_hash: string | null
          observed_at: string
          product_id: string
          state: string
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active: boolean
          base_plan_id: string
          created_at?: string
          customer_id: string
          encrypted_token: string
          expires_at: string
          linked_token_hash?: string | null
          observed_at: string
          product_id: string
          state: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          base_plan_id?: string
          created_at?: string
          customer_id?: string
          encrypted_token?: string
          expires_at?: string
          linked_token_hash?: string | null
          observed_at?: string
          product_id?: string
          state?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_play_purchases_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      jaspay_orders: {
        Row: {
          cost: number
          created_at: string
          customer_id: string
          expires_at: string | null
          id: string
          idempotency_key: string
          kasera_id: string | null
          order_code: string | null
          order_payload: Json | null
          payment_method: string
          payment_status: string
          product_key: string
          product_name: string
          provider_order_id: string | null
          qr_image: string | null
          qty: number
          refunded_at: string | null
          status: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cost: number
          created_at?: string
          customer_id: string
          expires_at?: string | null
          id?: string
          idempotency_key: string
          kasera_id?: string | null
          order_code?: string | null
          order_payload?: Json | null
          payment_method?: string
          payment_status?: string
          product_key: string
          product_name: string
          provider_order_id?: string | null
          qr_image?: string | null
          qty: number
          refunded_at?: string | null
          status?: string
          total: number
          updated_at?: string
        }
        Update: {
          cost?: number
          created_at?: string
          customer_id?: string
          expires_at?: string | null
          id?: string
          idempotency_key?: string
          kasera_id?: string | null
          order_code?: string | null
          order_payload?: Json | null
          payment_method?: string
          payment_status?: string
          product_key?: string
          product_name?: string
          provider_order_id?: string | null
          qr_image?: string | null
          qty?: number
          refunded_at?: string | null
          status?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jaspay_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      library_items: {
        Row: {
          access_code_id: string | null
          created_at: string
          customer_id: string
          delivered_at: string
          duration_snapshot: string
          id: string
          item_type: string
          logo_snapshot: string
          order_id: string
          product_id: string | null
          product_name_snapshot: string
          product_stock_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_code_id?: string | null
          created_at?: string
          customer_id: string
          delivered_at?: string
          duration_snapshot?: string
          id?: string
          item_type: string
          logo_snapshot?: string
          order_id: string
          product_id?: string | null
          product_name_snapshot: string
          product_stock_id?: string | null
        }
        Update: {
          access_code_id?: string | null
          created_at?: string
          customer_id?: string
          delivered_at?: string
          duration_snapshot?: string
          id?: string
          item_type?: string
          logo_snapshot?: string
          order_id?: string
          product_id?: string | null
          product_name_snapshot?: string
          product_stock_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "library_items_access_code_id_fkey"
            columns: ["access_code_id"]
            isOneToOne: false
            referencedRelation: "access_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_items_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_items_product_stock_id_fkey"
            columns: ["product_stock_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      login_pairs: {
        Row: {
          created_at: string
          enc_token: string
          is_new: boolean
          pair_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enc_token: string
          is_new?: boolean
          pair_hash: string
        }
        Update: {
          created_at?: string
          enc_token?: string
          is_new?: boolean
          pair_hash?: string
        }
        Relationships: []
      }
      order_stock_items: {
        Row: {
          order_id: string
          product_stock_id: string
          unit_index: number
        }
        ComputedFields: never
        Insert: {
          order_id: string
          product_stock_id: string
          unit_index: number
        }
        Update: {
          order_id?: string
          product_stock_id?: string
          unit_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_stock_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_stock_items_product_stock_id_fkey"
            columns: ["product_stock_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          customer_id: string
          duration_snapshot: string
          expires_at: string | null
          fulfillment_status: string
          id: string
          logo_snapshot: string
          order_code: string
          order_type: string
          paid_at: string | null
          payment_status: string
          plan_id: string | null
          price_snapshot: number
          product_id: string | null
          product_name_snapshot: string
          provider: string
          provider_amount: number | null
          provider_order_id: string | null
          provider_signature: string | null
          qris_image: string | null
          qris_url: string | null
          quantity: number
          reserved_stock_id: string | null
          unit_price_snapshot: number | null
          updated_at: string
          via_api: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          duration_snapshot?: string
          expires_at?: string | null
          fulfillment_status?: string
          id?: string
          logo_snapshot?: string
          order_code: string
          order_type: string
          paid_at?: string | null
          payment_status?: string
          plan_id?: string | null
          price_snapshot: number
          product_id?: string | null
          product_name_snapshot: string
          provider?: string
          provider_amount?: number | null
          provider_order_id?: string | null
          provider_signature?: string | null
          qris_image?: string | null
          qris_url?: string | null
          quantity?: number
          reserved_stock_id?: string | null
          unit_price_snapshot?: number | null
          updated_at?: string
          via_api?: boolean
        }
        Update: {
          created_at?: string
          customer_id?: string
          duration_snapshot?: string
          expires_at?: string | null
          fulfillment_status?: string
          id?: string
          logo_snapshot?: string
          order_code?: string
          order_type?: string
          paid_at?: string | null
          payment_status?: string
          plan_id?: string | null
          price_snapshot?: number
          product_id?: string | null
          product_name_snapshot?: string
          provider?: string
          provider_amount?: number | null
          provider_order_id?: string | null
          provider_signature?: string | null
          qris_image?: string | null
          qris_url?: string | null
          quantity?: number
          reserved_stock_id?: string | null
          unit_price_snapshot?: number | null
          updated_at?: string
          via_api?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "reseller_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          event_status: string | null
          id: string
          order_id: string | null
          payload_safe: Json | null
          processed_at: string | null
          provider: string
          received_at: string
          signature_valid: boolean | null
          source: string
        }
        ComputedFields: never
        Insert: {
          event_status?: string | null
          id?: string
          order_id?: string | null
          payload_safe?: Json | null
          processed_at?: string | null
          provider?: string
          received_at?: string
          signature_valid?: boolean | null
          source: string
        }
        Update: {
          event_status?: string | null
          id?: string
          order_id?: string | null
          payload_safe?: Json | null
          processed_at?: string | null
          provider?: string
          received_at?: string
          signature_valid?: boolean | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      popups: {
        Row: {
          created_at: string
          display_order: number
          frequency: string
          id: string
          image_url: string
          is_active: boolean
          target_url: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          frequency?: string
          id?: string
          image_url?: string
          is_active?: boolean
          target_url?: string
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          frequency?: string
          id?: string
          image_url?: string
          is_active?: boolean
          target_url?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ppob_catalog_cache: {
        Row: {
          id: string
          next_refresh_at: string
          payload: Json | null
          refreshed_at: string | null
        }
        ComputedFields: never
        Insert: {
          id: string
          next_refresh_at?: string
          payload?: Json | null
          refreshed_at?: string | null
        }
        Update: {
          id?: string
          next_refresh_at?: string
          payload?: Json | null
          refreshed_at?: string | null
        }
        Relationships: []
      }
      ppob_orders: {
        Row: {
          cost: number
          created_at: string
          customer_id: string
          denom_id: number
          expires_at: string | null
          fulfillment_status: string
          game_id: number
          id: string
          order_code: string
          payment_method: string
          payment_provider_id: string | null
          payment_status: string
          product_code: string
          product_name: string
          provider_trx_id: string | null
          qris_image: string | null
          refunded_at: string | null
          request_id: string
          server_id: string
          target_id: string
          total: number
          updated_at: string
          voucher: string | null
        }
        ComputedFields: never
        Insert: {
          cost: number
          created_at?: string
          customer_id: string
          denom_id: number
          expires_at?: string | null
          fulfillment_status?: string
          game_id: number
          id?: string
          order_code: string
          payment_method?: string
          payment_provider_id?: string | null
          payment_status?: string
          product_code?: string
          product_name: string
          provider_trx_id?: string | null
          qris_image?: string | null
          refunded_at?: string | null
          request_id: string
          server_id?: string
          target_id: string
          total: number
          updated_at?: string
          voucher?: string | null
        }
        Update: {
          cost?: number
          created_at?: string
          customer_id?: string
          denom_id?: number
          expires_at?: string | null
          fulfillment_status?: string
          game_id?: number
          id?: string
          order_code?: string
          payment_method?: string
          payment_provider_id?: string | null
          payment_status?: string
          product_code?: string
          product_name?: string
          provider_trx_id?: string | null
          qris_image?: string | null
          refunded_at?: string | null
          request_id?: string
          server_id?: string
          target_id?: string
          total?: number
          updated_at?: string
          voucher?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ppob_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      price_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          new_price: number
          old_price: number
          product_id: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_price: number
          old_price: number
          product_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_price?: number
          old_price?: number
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_stock: {
        Row: {
          created_at: string
          email_or_username: string | null
          enc_cookies: string | null
          enc_link: string | null
          enc_password: string | null
          id: string
          label: string
          notes: string
          product_id: string
          reserved_order_id: string | null
          reserved_until: string | null
          sold_order_id: string | null
          status: string
          stock_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_or_username?: string | null
          enc_cookies?: string | null
          enc_link?: string | null
          enc_password?: string | null
          id?: string
          label?: string
          notes?: string
          product_id: string
          reserved_order_id?: string | null
          reserved_until?: string | null
          sold_order_id?: string | null
          status?: string
          stock_type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email_or_username?: string | null
          enc_cookies?: string | null
          enc_link?: string | null
          enc_password?: string | null
          id?: string
          label?: string
          notes?: string
          product_id?: string
          reserved_order_id?: string | null
          reserved_until?: string | null
          sold_order_id?: string | null
          status?: string
          stock_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_stock_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          accent_color: string
          archived_at: string | null
          created_at: string
          description: string
          display_order: number
          duration_label: string
          id: string
          is_active: boolean
          logo_url: string
          name: string
          package_label: string
          price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          archived_at?: string | null
          created_at?: string
          description?: string
          display_order?: number
          duration_label?: string
          id?: string
          is_active?: boolean
          logo_url?: string
          name: string
          package_label?: string
          price: number
          updated_at?: string
        }
        Update: {
          accent_color?: string
          archived_at?: string | null
          created_at?: string
          description?: string
          display_order?: number
          duration_label?: string
          id?: string
          is_active?: boolean
          logo_url?: string
          name?: string
          package_label?: string
          price?: number
          updated_at?: string
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          created_at: string
          customer_id: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          token: string
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          token?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          bucket: string
          hits: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          window_start?: string
        }
        Update: {
          bucket?: string
          hits?: number
          window_start?: string
        }
        Relationships: []
      }
      referral_accounts: {
        Row: {
          available_balance: number
          code: string
          created_at: string
          creator_review_note: string | null
          creator_reviewed_at: string | null
          creator_status: string
          creator_submitted_at: string | null
          creator_trial_granted_at: string | null
          customer_id: string
          full_name: string | null
          instagram_url: string | null
          referral_mode: string | null
          tiktok_name: string | null
          tiktok_url: string | null
          total_earned: number
          total_withdrawn: number
          updated_at: string
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          available_balance?: number
          code: string
          created_at?: string
          creator_review_note?: string | null
          creator_reviewed_at?: string | null
          creator_status?: string
          creator_submitted_at?: string | null
          creator_trial_granted_at?: string | null
          customer_id: string
          full_name?: string | null
          instagram_url?: string | null
          referral_mode?: string | null
          tiktok_name?: string | null
          tiktok_url?: string | null
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          youtube_url?: string | null
        }
        Update: {
          available_balance?: number
          code?: string
          created_at?: string
          creator_review_note?: string | null
          creator_reviewed_at?: string | null
          creator_status?: string
          creator_submitted_at?: string | null
          creator_trial_granted_at?: string | null
          customer_id?: string
          full_name?: string | null
          instagram_url?: string | null
          referral_mode?: string | null
          tiktok_name?: string | null
          tiktok_url?: string | null
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          youtube_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referral_accounts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_attributions: {
        Row: {
          created_at: string
          invitee_customer_id: string
          referral_code_snapshot: string
          referrer_customer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          invitee_customer_id: string
          referral_code_snapshot: string
          referrer_customer_id: string
        }
        Update: {
          created_at?: string
          invitee_customer_id?: string
          referral_code_snapshot?: string
          referrer_customer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_attributions_invitee_customer_id_fkey"
            columns: ["invitee_customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_attributions_referrer_customer_id_fkey"
            columns: ["referrer_customer_id"]
            isOneToOne: false
            referencedRelation: "referral_accounts"
            referencedColumns: ["customer_id"]
          },
        ]
      }
      referral_rewards: {
        Row: {
          amount: number
          created_at: string
          event_key: string
          id: string
          invitee_customer_id: string
          membership_id: string
          referrer_customer_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          event_key: string
          id?: string
          invitee_customer_id: string
          membership_id: string
          referrer_customer_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          event_key?: string
          id?: string
          invitee_customer_id?: string
          membership_id?: string
          referrer_customer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_rewards_invitee_customer_id_fkey"
            columns: ["invitee_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_rewards_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "reseller_memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_rewards_referrer_customer_id_fkey"
            columns: ["referrer_customer_id"]
            isOneToOne: false
            referencedRelation: "referral_accounts"
            referencedColumns: ["customer_id"]
          },
        ]
      }
      referral_withdrawals: {
        Row: {
          admin_note: string | null
          amount: number
          bank_name: string | null
          created_at: string
          customer_id: string
          destination_name: string
          destination_number: string
          id: string
          method: string
          reviewed_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount: number
          bank_name?: string | null
          created_at?: string
          customer_id: string
          destination_name: string
          destination_number: string
          id?: string
          method: string
          reviewed_at?: string | null
          status?: string
        }
        Update: {
          admin_note?: string | null
          amount?: number
          bank_name?: string | null
          created_at?: string
          customer_id?: string
          destination_name?: string
          destination_number?: string
          id?: string
          method?: string
          reviewed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_withdrawals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "referral_accounts"
            referencedColumns: ["customer_id"]
          },
        ]
      }
      reseller_memberships: {
        Row: {
          access_code_id: string | null
          created_at: string
          customer_id: string
          duration_days: number | null
          expires_at: string | null
          id: string
          plan_id: string | null
          plan_name_snapshot: string
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          source: string
          starts_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_code_id?: string | null
          created_at?: string
          customer_id: string
          duration_days?: number | null
          expires_at?: string | null
          id?: string
          plan_id?: string | null
          plan_name_snapshot: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          source?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          access_code_id?: string | null
          created_at?: string
          customer_id?: string
          duration_days?: number | null
          expires_at?: string | null
          id?: string
          plan_id?: string | null
          plan_name_snapshot?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          source?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_memberships_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reseller_memberships_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "reseller_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_plans: {
        Row: {
          created_at: string
          duration_days: number | null
          id: string
          is_active: boolean
          name: string
          price: number
          promo_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_days?: number | null
          id?: string
          is_active?: boolean
          name: string
          price: number
          promo_price?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          duration_days?: number | null
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          promo_price?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      reseller_status_history: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          id: string
          membership_id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          id?: string
          membership_id: string
          reason?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          id?: string
          membership_id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reseller_status_history_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "reseller_memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          setting_key: string
          setting_value: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          setting_key: string
          setting_value: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          setting_key?: string
          setting_value?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      trial_campaigns: {
        Row: {
          claimed_count: number
          created_at: string
          created_by: string | null
          duration_days: number
          id: string
          is_active: boolean
          max_claims: number
          note: string
        }
        ComputedFields: never
        Insert: {
          claimed_count?: number
          created_at?: string
          created_by?: string | null
          duration_days: number
          id?: string
          is_active?: boolean
          max_claims: number
          note?: string
        }
        Update: {
          claimed_count?: number
          created_at?: string
          created_by?: string | null
          duration_days?: number
          id?: string
          is_active?: boolean
          max_claims?: number
          note?: string
        }
        Relationships: []
      }
      trial_claims: {
        Row: {
          campaign_id: string
          created_at: string
          customer_id: string
          id: string
          ip_hash: string
          membership_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          customer_id: string
          id?: string
          ip_hash: string
          membership_id?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          ip_hash?: string
          membership_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trial_claims_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "trial_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_claims_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      method_media: {
        Row: {
          caption: string
          created_at: string
          display_order: number
          id: string
          media_type: string
          method_id: string
          mime_type: string
          size_bytes: number
          storage_path: string
          storage_provider: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          created_at?: string
          display_order?: number
          id?: string
          media_type: string
          method_id: string
          mime_type?: string
          size_bytes?: number
          storage_path: string
          storage_provider?: string
        }
        Update: {
          caption?: string
          created_at?: string
          display_order?: number
          id?: string
          media_type?: string
          method_id?: string
          mime_type?: string
          size_bytes?: number
          storage_path?: string
          storage_provider?: string
        }
        Relationships: []
      }
      methods: {
        Row: {
          created_at: string
          description: string
          display_order: number
          id: string
          is_active: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          display_order?: number
          id?: string
          is_active?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          display_order?: number
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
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
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      available_stock_counts: {
        Args: { _products: string[] }
        Returns: {
          product_id: string
          stock: number
        }[]
      }
      balance_purchase: {
        Args: {
          _customer: string
          _order_code: string
          _product: string
          _quantity: number
        }
        Returns: string
      }
      claim_trial: {
        Args: { _customer: string; _ip_hash: string }
        Returns: Json
      }
      create_bulk_product_order: {
        Args: {
          _customer: string
          _order_code: string
          _product: string
          _quantity: number
          _reserve_minutes: number
        }
        Returns: string
      }
      creator_market_create_order: {
        Args: {
          _buyer: string
          _creator_percent: number
          _idempotency: string
          _product: string
        }
        Returns: string
      }
      creator_market_finalize_paid: {
        Args: {
          _order: string
          _provider_amount: number
          _provider_order_id: string
        }
        Returns: string
      }
      creator_market_refund: {
        Args: { _admin: string; _order: string; _reason: string }
        Returns: string
      }
      expire_order: {
        Args: { _order: string; _status: string }
        Returns: undefined
      }
      finalize_paid_order: {
        Args: { _order: string; _provider_amount: number }
        Returns: string
      }
      finalize_reseller_order: {
        Args: {
          _code_hash: string
          _enc: string
          _masked: string
          _order: string
          _provider_amount: number
        }
        Returns: string
      }
      finalize_subscription_order: {
        Args: { _order: string; _provider_amount: number }
        Returns: string
      }
      finalize_topup: {
        Args: { _order: string; _provider_amount: number }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hit_rate_limit: {
        Args: { _bucket: string; _max: number; _window_seconds: number }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      jaspay_balance_create: {
        Args: {
          _cost: number
          _customer: string
          _idempotency: string
          _name: string
          _product: string
          _qty: number
          _total: number
        }
        Returns: string
      }
      jaspay_claim_qris_fulfill: {
        Args: { _order_id: string }
        Returns: boolean
      }
      jaspay_refund_order: { Args: { _order_id: string }; Returns: boolean }
      ppob_acquire_sync: { Args: Record<PropertyKey, never>; Returns: boolean }
      ppob_balance_create: {
        Args: {
          _code: string
          _cost: number
          _customer: string
          _denom: number
          _game: number
          _name: string
          _product: string
          _request: string
          _server: string
          _target: string
          _total: number
        }
        Returns: string
      }
      ppob_claim_fulfillment: {
        Args: { _amount: number; _customer: string; _order: string }
        Returns: boolean
      }
      product_stock_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          available: number
          cookies: number
          email: number
          link: number
          product_id: string
          reserved: number
          sold: number
        }[]
      }
      referral_apply_creator: {
        Args: {
          _customer: string
          _full_name: string
          _instagram_url: string
          _tiktok_name: string
          _tiktok_url: string
          _youtube_url: string
        }
        Returns: undefined
      }
      referral_bind: {
        Args: { _code: string; _invitee: string }
        Returns: string
      }
      referral_bind_signup: {
        Args: { _code: string; _invitee: string }
        Returns: string
      }
      referral_cancel_withdrawal: {
        Args: { _customer: string; _withdrawal: string }
        Returns: undefined
      }
      referral_ensure_account: {
        Args: { _customer: string }
        Returns: {
          available_balance: number
          code: string
          created_at: string
          creator_review_note: string | null
          creator_reviewed_at: string | null
          creator_status: string
          creator_submitted_at: string | null
          creator_trial_granted_at: string | null
          customer_id: string
          full_name: string | null
          instagram_url: string | null
          referral_mode: string | null
          tiktok_name: string | null
          tiktok_url: string | null
          total_earned: number
          total_withdrawn: number
          updated_at: string
          youtube_url: string | null
        }
        SetofOptions: {
          from: "*"
          to: "referral_accounts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      referral_request_withdrawal: {
        Args: {
          _amount: number
          _bank_name: string
          _customer: string
          _destination_name: string
          _destination_number: string
          _method: string
        }
        Returns: string
      }
      referral_review_creator: {
        Args: { _approve: boolean; _customer: string; _note: string }
        Returns: undefined
      }
      referral_review_withdrawal: {
        Args: { _note: string; _status: string; _withdrawal: string }
        Returns: undefined
      }
      referral_reward_membership: {
        Args: { _event: string; _membership: string }
        Returns: number
      }
      referral_set_mode: {
        Args: { _customer: string; _mode: string }
        Returns: {
          available_balance: number
          code: string
          created_at: string
          creator_review_note: string | null
          creator_reviewed_at: string | null
          creator_status: string
          creator_submitted_at: string | null
          creator_trial_granted_at: string | null
          customer_id: string
          full_name: string | null
          instagram_url: string | null
          referral_mode: string | null
          tiktok_name: string | null
          tiktok_url: string | null
          total_earned: number
          total_withdrawn: number
          updated_at: string
          youtube_url: string | null
        }
        SetofOptions: {
          from: "*"
          to: "referral_accounts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      release_stale_reservations: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      sync_google_play_purchase: {
        Args: {
          _account: string
          _active: boolean
          _customer: string
          _encrypted: string
          _event: string
          _expiry: string
          _hash: string
          _linked: string
          _observed: string
          _plan: string
          _source: string
          _state: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "super_admin"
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
      app_role: ["admin", "super_admin"],
    },
  },
} as const
