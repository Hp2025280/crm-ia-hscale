
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ad_conversion_uploads": {
                  Row: {
                    "attempts": number,"conversion": string,"created_at": string,"id": string,"last_error": string | null,"lead_id": string,"occurred_at": string,"request_id": string | null,"sent_at": string | null,"status": string,"tenant_id": string,"updated_at": string,"value_cents": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"conversion": string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"lead_id": string,"occurred_at": string,"request_id"?: string | null,"sent_at"?: string | null,"status"?: string,"tenant_id": string,"updated_at"?: string,"value_cents"?: number | null
                  }
                  Update: {
                    "attempts"?: number,"conversion"?: string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"lead_id"?: string,"occurred_at"?: string,"request_id"?: string | null,"sent_at"?: string | null,"status"?: string,"tenant_id"?: string,"updated_at"?: string,"value_cents"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ad_conversion_uploads_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_conversion_uploads_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"ai_runs": {
                  Row: {
                    "cache_read_tokens": number | null,"cache_write_tokens": number | null,"conversation_id": string | null,"created_at": string,"error": string | null,"id": string,"input": NonNullable<Json>,"input_tokens": number | null,"latency_ms": number | null,"lead_id": string | null,"model": string,"output": Json | null,"output_tokens": number | null,"purpose": string,"status": string,"tenant_id": string,"tool_calls": NonNullable<Json>,"trigger_message_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cache_read_tokens"?: number | null,"cache_write_tokens"?: number | null,"conversation_id"?: string | null,"created_at"?: string,"error"?: string | null,"id"?: string,"input": NonNullable<Json>,"input_tokens"?: number | null,"latency_ms"?: number | null,"lead_id"?: string | null,"model": string,"output"?: Json | null,"output_tokens"?: number | null,"purpose": string,"status": string,"tenant_id": string,"tool_calls"?: NonNullable<Json>,"trigger_message_id"?: string | null
                  }
                  Update: {
                    "cache_read_tokens"?: number | null,"cache_write_tokens"?: number | null,"conversation_id"?: string | null,"created_at"?: string,"error"?: string | null,"id"?: string,"input"?: NonNullable<Json>,"input_tokens"?: number | null,"latency_ms"?: number | null,"lead_id"?: string | null,"model"?: string,"output"?: Json | null,"output_tokens"?: number | null,"purpose"?: string,"status"?: string,"tenant_id"?: string,"tool_calls"?: NonNullable<Json>,"trigger_message_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_runs_tenant_id_conversation_id_fkey"
      columns: ["tenant_id","conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ai_runs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_runs_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ai_runs_tenant_id_trigger_message_id_fkey"
      columns: ["tenant_id","trigger_message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"appointment_requests": {
                  Row: {
                    "cancel_reason": string | null,"confirmed_by": string | null,"confirmed_end": string | null,"confirmed_start": string | null,"created_at": string,"created_by": string,"external_calendar_ref": string | null,"id": string,"lead_id": string,"preferred_date": string | null,"preferred_notes": string | null,"preferred_period": string,"service_type": string,"status": string,"technician_name": string | null,"technician_user_id": string | null,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_reason"?: string | null,"confirmed_by"?: string | null,"confirmed_end"?: string | null,"confirmed_start"?: string | null,"created_at"?: string,"created_by": string,"external_calendar_ref"?: string | null,"id"?: string,"lead_id": string,"preferred_date"?: string | null,"preferred_notes"?: string | null,"preferred_period"?: string,"service_type"?: string,"status"?: string,"technician_name"?: string | null,"technician_user_id"?: string | null,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "cancel_reason"?: string | null,"confirmed_by"?: string | null,"confirmed_end"?: string | null,"confirmed_start"?: string | null,"created_at"?: string,"created_by"?: string,"external_calendar_ref"?: string | null,"id"?: string,"lead_id"?: string,"preferred_date"?: string | null,"preferred_notes"?: string | null,"preferred_period"?: string,"service_type"?: string,"status"?: string,"technician_name"?: string | null,"technician_user_id"?: string | null,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_requests_technician_fkey"
      columns: ["tenant_id","technician_user_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["tenant_id","user_id"]
    },{
      foreignKeyName: "appointment_requests_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointment_requests_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"call_tasks": {
                  Row: {
                    "assigned_user_id": string | null,"cancelled_reason": string | null,"created_at": string,"due_at": string,"ended_at": string | null,"id": string,"kind": string,"lead_id": string,"notes": string | null,"outcome": string | null,"started_at": string | null,"started_by": string | null,"status": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_user_id"?: string | null,"cancelled_reason"?: string | null,"created_at"?: string,"due_at": string,"ended_at"?: string | null,"id"?: string,"kind": string,"lead_id": string,"notes"?: string | null,"outcome"?: string | null,"started_at"?: string | null,"started_by"?: string | null,"status"?: string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_user_id"?: string | null,"cancelled_reason"?: string | null,"created_at"?: string,"due_at"?: string,"ended_at"?: string | null,"id"?: string,"kind"?: string,"lead_id"?: string,"notes"?: string | null,"outcome"?: string | null,"started_at"?: string | null,"started_by"?: string | null,"status"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "call_tasks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "call_tasks_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"consents": {
                  Row: {
                    "captured_at": string,"channels": (string)[],"consent_text": string,"consent_text_version": string,"created_at": string,"id": string,"ip": unknown,"lead_id": string,"page_url": string | null,"phone": string,"source_id": string | null,"tenant_id": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "captured_at": string,"channels": (string)[],"consent_text": string,"consent_text_version": string,"created_at"?: string,"id"?: string,"ip"?: unknown,"lead_id": string,"page_url"?: string | null,"phone": string,"source_id"?: string | null,"tenant_id": string,"user_agent"?: string | null
                  }
                  Update: {
                    "captured_at"?: string,"channels"?: (string)[],"consent_text"?: string,"consent_text_version"?: string,"created_at"?: string,"id"?: string,"ip"?: unknown,"lead_id"?: string,"page_url"?: string | null,"phone"?: string,"source_id"?: string | null,"tenant_id"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "consents_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consents_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "consents_tenant_id_source_id_fkey"
      columns: ["tenant_id","source_id"]
isOneToOne: false
      referencedRelation: "lead_sources"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "assigned_user_id": string | null,"created_at": string,"id": string,"last_message_at": string | null,"lead_id": string,"state": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_user_id"?: string | null,"created_at"?: string,"id"?: string,"last_message_at"?: string | null,"lead_id": string,"state"?: string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_user_id"?: string | null,"created_at"?: string,"id"?: string,"last_message_at"?: string | null,"lead_id"?: string,"state"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: true
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"handoffs": {
                  Row: {
                    "conversation_id": string,"created_at": string,"id": string,"lead_id": string,"reason": string,"requested_by": string,"resolved_at": string | null,"resolved_by": string | null,"summary": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"created_at"?: string,"id"?: string,"lead_id": string,"reason": string,"requested_by": string,"resolved_at"?: string | null,"resolved_by"?: string | null,"summary"?: string,"tenant_id": string
                  }
                  Update: {
                    "conversation_id"?: string,"created_at"?: string,"id"?: string,"lead_id"?: string,"reason"?: string,"requested_by"?: string,"resolved_at"?: string | null,"resolved_by"?: string | null,"summary"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "handoffs_tenant_id_conversation_id_fkey"
      columns: ["tenant_id","conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "handoffs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "handoffs_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"integration_errors": {
                  Row: {
                    "context": NonNullable<Json>,"created_at": string,"error_code": string | null,"id": string,"lead_id": string | null,"message": string,"operation": string,"provider": string,"resolved_at": string | null,"resolved_by": string | null,"tenant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "context"?: NonNullable<Json>,"created_at"?: string,"error_code"?: string | null,"id"?: string,"lead_id"?: string | null,"message": string,"operation": string,"provider": string,"resolved_at"?: string | null,"resolved_by"?: string | null,"tenant_id"?: string | null
                  }
                  Update: {
                    "context"?: NonNullable<Json>,"created_at"?: string,"error_code"?: string | null,"id"?: string,"lead_id"?: string | null,"message"?: string,"operation"?: string,"provider"?: string,"resolved_at"?: string | null,"resolved_by"?: string | null,"tenant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "integration_errors_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "integration_errors_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"landing_domains": {
                  Row: {
                    "created_at": string,"host": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"host": string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"host"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "landing_domains_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"landing_pages": {
                  Row: {
                    "content": NonNullable<Json>,"created_at": string,"id": string,"is_active": boolean,"service_type": string,"slug": string,"source_id": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"is_active"?: boolean,"service_type"?: string,"slug": string,"source_id": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"is_active"?: boolean,"service_type"?: string,"slug"?: string,"source_id"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "landing_pages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "landing_pages_tenant_id_source_id_fkey"
      columns: ["tenant_id","source_id"]
isOneToOne: false
      referencedRelation: "lead_sources"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"lead_attributions": {
                  Row: {
                    "created_at": string,"first_seen_at": string | null,"gbraid": string | null,"gclid": string | null,"id": string,"landing_url": string | null,"lead_id": string,"referrer": string | null,"source_id": string | null,"tenant_id": string,"utm_campaign": string | null,"utm_content": string | null,"utm_medium": string | null,"utm_source": string | null,"utm_term": string | null,"wbraid": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"first_seen_at"?: string | null,"gbraid"?: string | null,"gclid"?: string | null,"id"?: string,"landing_url"?: string | null,"lead_id": string,"referrer"?: string | null,"source_id"?: string | null,"tenant_id": string,"utm_campaign"?: string | null,"utm_content"?: string | null,"utm_medium"?: string | null,"utm_source"?: string | null,"utm_term"?: string | null,"wbraid"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"first_seen_at"?: string | null,"gbraid"?: string | null,"gclid"?: string | null,"id"?: string,"landing_url"?: string | null,"lead_id"?: string,"referrer"?: string | null,"source_id"?: string | null,"tenant_id"?: string,"utm_campaign"?: string | null,"utm_content"?: string | null,"utm_medium"?: string | null,"utm_source"?: string | null,"utm_term"?: string | null,"wbraid"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_attributions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_attributions_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "lead_attributions_tenant_id_source_id_fkey"
      columns: ["tenant_id","source_id"]
isOneToOne: false
      referencedRelation: "lead_sources"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"lead_quotes": {
                  Row: {
                    "created_at": string,"lead_id": string,"options": NonNullable<Json>,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"lead_id": string,"options"?: NonNullable<Json>,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"lead_id"?: string,"options"?: NonNullable<Json>,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_quotes_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_quotes_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: true
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"lead_sources": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"kind": string,"name": string,"public_key_hash": string | null,"server_key_hash": string | null,"slug": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"kind": string,"name": string,"public_key_hash"?: string | null,"server_key_hash"?: string | null,"slug": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"kind"?: string,"name"?: string,"public_key_hash"?: string | null,"server_key_hash"?: string | null,"slug"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_sources_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "address_line1": string | null,"address_line2": string | null,"assigned_user_id": string | null,"city": string | null,"created_at": string,"deal_value_cents": number | null,"email": string | null,"first_human_attempt_at": string | null,"first_name": string | null,"id": string,"last_inbound_at": string | null,"last_name": string | null,"last_outbound_at": string | null,"lost_reason": string | null,"next_action": string | null,"next_action_at": string | null,"notes": string,"phone": string,"property_type": string,"qualification": NonNullable<Json>,"service_type": string,"source_id": string | null,"stage": string,"state": string | null,"tenant_id": string,"timezone": string | null,"updated_at": string,"urgency": string,"won_at": string | null,"zip": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1"?: string | null,"address_line2"?: string | null,"assigned_user_id"?: string | null,"city"?: string | null,"created_at"?: string,"deal_value_cents"?: number | null,"email"?: string | null,"first_human_attempt_at"?: string | null,"first_name"?: string | null,"id"?: string,"last_inbound_at"?: string | null,"last_name"?: string | null,"last_outbound_at"?: string | null,"lost_reason"?: string | null,"next_action"?: string | null,"next_action_at"?: string | null,"notes"?: string,"phone": string,"property_type"?: string,"qualification"?: NonNullable<Json>,"service_type"?: string,"source_id"?: string | null,"stage"?: string,"state"?: string | null,"tenant_id": string,"timezone"?: string | null,"updated_at"?: string,"urgency"?: string,"won_at"?: string | null,"zip"?: string | null
                  }
                  Update: {
                    "address_line1"?: string | null,"address_line2"?: string | null,"assigned_user_id"?: string | null,"city"?: string | null,"created_at"?: string,"deal_value_cents"?: number | null,"email"?: string | null,"first_human_attempt_at"?: string | null,"first_name"?: string | null,"id"?: string,"last_inbound_at"?: string | null,"last_name"?: string | null,"last_outbound_at"?: string | null,"lost_reason"?: string | null,"next_action"?: string | null,"next_action_at"?: string | null,"notes"?: string,"phone"?: string,"property_type"?: string,"qualification"?: NonNullable<Json>,"service_type"?: string,"source_id"?: string | null,"stage"?: string,"state"?: string | null,"tenant_id"?: string,"timezone"?: string | null,"updated_at"?: string,"urgency"?: string,"won_at"?: string | null,"zip"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_tenant_id_source_id_fkey"
      columns: ["tenant_id","source_id"]
isOneToOne: false
      referencedRelation: "lead_sources"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "alert_phone": string | null,"created_at": string,"display_name": string,"id": string,"receives_alerts": boolean,"role": string,"tenant_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_phone"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"receives_alerts"?: boolean,"role": string,"tenant_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "alert_phone"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"receives_alerts"?: boolean,"role"?: string,"tenant_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "blocked_reason": string | null,"body": string,"conversation_id": string,"created_at": string,"dedup_key": string | null,"delivered_at": string | null,"direction": string,"error_code": string | null,"error_message": string | null,"from_e164": string,"id": string,"lead_id": string,"num_segments": number | null,"sender_type": string,"sender_user_id": string | null,"sent_at": string | null,"status": string,"template_key": string | null,"tenant_id": string,"to_e164": string,"twilio_sid": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_reason"?: string | null,"body": string,"conversation_id": string,"created_at"?: string,"dedup_key"?: string | null,"delivered_at"?: string | null,"direction": string,"error_code"?: string | null,"error_message"?: string | null,"from_e164": string,"id"?: string,"lead_id": string,"num_segments"?: number | null,"sender_type": string,"sender_user_id"?: string | null,"sent_at"?: string | null,"status": string,"template_key"?: string | null,"tenant_id": string,"to_e164": string,"twilio_sid"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "blocked_reason"?: string | null,"body"?: string,"conversation_id"?: string,"created_at"?: string,"dedup_key"?: string | null,"delivered_at"?: string | null,"direction"?: string,"error_code"?: string | null,"error_message"?: string | null,"from_e164"?: string,"id"?: string,"lead_id"?: string,"num_segments"?: number | null,"sender_type"?: string,"sender_user_id"?: string | null,"sent_at"?: string | null,"status"?: string,"template_key"?: string | null,"tenant_id"?: string,"to_e164"?: string,"twilio_sid"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_tenant_id_conversation_id_fkey"
      columns: ["tenant_id","conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "messages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"opt_outs": {
                  Row: {
                    "channel": string,"created_at": string,"id": string,"message_id": string | null,"phone": string,"revoked_at": string | null,"revoked_source": string | null,"source": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel"?: string,"created_at"?: string,"id"?: string,"message_id"?: string | null,"phone": string,"revoked_at"?: string | null,"revoked_source"?: string | null,"source": string,"tenant_id": string
                  }
                  Update: {
                    "channel"?: string,"created_at"?: string,"id"?: string,"message_id"?: string | null,"phone"?: string,"revoked_at"?: string | null,"revoked_source"?: string | null,"source"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opt_outs_message_fk"
      columns: ["tenant_id","message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "opt_outs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"phone_numbers": {
                  Row: {
                    "created_at": string,"e164": string,"id": string,"is_active": boolean,"tenant_id": string,"twilio_messaging_service_sid": string | null,"twilio_phone_number_sid": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"e164": string,"id"?: string,"is_active"?: boolean,"tenant_id": string,"twilio_messaging_service_sid"?: string | null,"twilio_phone_number_sid"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"e164"?: string,"id"?: string,"is_active"?: boolean,"tenant_id"?: string,"twilio_messaging_service_sid"?: string | null,"twilio_phone_number_sid"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "phone_numbers_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"pipeline_events": {
                  Row: {
                    "actor_type": string,"actor_user_id": string | null,"created_at": string,"data": NonNullable<Json>,"from_value": string | null,"id": string,"lead_id": string,"tenant_id": string,"to_value": string | null,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_type": string,"actor_user_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"from_value"?: string | null,"id"?: string,"lead_id": string,"tenant_id": string,"to_value"?: string | null,"type": string
                  }
                  Update: {
                    "actor_type"?: string,"actor_user_id"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"from_value"?: string | null,"id"?: string,"lead_id"?: string,"tenant_id"?: string,"to_value"?: string | null,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pipeline_events_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pipeline_events_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"report_photos": {
                  Row: {
                    "category": string,"content_type": string,"created_at": string,"id": string,"report_id": string,"size_bytes": number,"storage_path": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string,"content_type": string,"created_at"?: string,"id"?: string,"report_id": string,"size_bytes": number,"storage_path": string,"tenant_id": string
                  }
                  Update: {
                    "category"?: string,"content_type"?: string,"created_at"?: string,"id"?: string,"report_id"?: string,"size_bytes"?: number,"storage_path"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_photos_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_photos_tenant_id_report_id_fkey"
      columns: ["tenant_id","report_id"]
isOneToOne: false
      referencedRelation: "visit_reports"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"scheduled_jobs": {
                  Row: {
                    "created_at": string,"cycle": number,"id": string,"inngest_event_id": string | null,"kind": string,"lead_id": string,"run_at": string,"skip_reason": string | null,"status": string,"step_key": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"cycle"?: number,"id"?: string,"inngest_event_id"?: string | null,"kind": string,"lead_id": string,"run_at": string,"skip_reason"?: string | null,"status"?: string,"step_key": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"cycle"?: number,"id"?: string,"inngest_event_id"?: string | null,"kind"?: string,"lead_id"?: string,"run_at"?: string,"skip_reason"?: string | null,"status"?: string,"step_key"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "scheduled_jobs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scheduled_jobs_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"staff_alerts": {
                  Row: {
                    "acknowledged_at": string | null,"acknowledged_by": string | null,"body": string,"created_at": string,"id": string,"kind": string,"lead_id": string | null,"sms_sent_at": string | null,"tenant_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"kind": string,"lead_id"?: string | null,"sms_sent_at"?: string | null,"tenant_id": string,"title": string
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"lead_id"?: string | null,"sms_sent_at"?: string | null,"tenant_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_alerts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_alerts_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "assigned_user_id": string | null,"created_at": string,"created_by": string | null,"done_at": string | null,"due_at": string,"id": string,"lead_id": string | null,"tenant_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_user_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"due_at": string,"id"?: string,"lead_id"?: string | null,"tenant_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_user_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"due_at"?: string,"id"?: string,"lead_id"?: string | null,"tenant_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"tenant_settings": {
                  Row: {
                    "approved_offer_text": string,"automations": NonNullable<Json>,"business_hours": NonNullable<Json>,"cadence": NonNullable<Json>,"consent_texts": NonNullable<Json>,"faq": NonNullable<Json>,"financing": NonNullable<Json>,"google_ads": NonNullable<Json>,"landing": NonNullable<Json>,"quiet_hours": NonNullable<Json>,"recovery_cadence": NonNullable<Json>,"service_zips": (string)[],"services": NonNullable<Json>,"templates": NonNullable<Json>,"tenant_id": string,"tone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_offer_text"?: string,"automations"?: NonNullable<Json>,"business_hours"?: NonNullable<Json>,"cadence"?: NonNullable<Json>,"consent_texts"?: NonNullable<Json>,"faq"?: NonNullable<Json>,"financing"?: NonNullable<Json>,"google_ads"?: NonNullable<Json>,"landing"?: NonNullable<Json>,"quiet_hours"?: NonNullable<Json>,"recovery_cadence"?: NonNullable<Json>,"service_zips"?: (string)[],"services"?: NonNullable<Json>,"templates"?: NonNullable<Json>,"tenant_id": string,"tone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "approved_offer_text"?: string,"automations"?: NonNullable<Json>,"business_hours"?: NonNullable<Json>,"cadence"?: NonNullable<Json>,"consent_texts"?: NonNullable<Json>,"faq"?: NonNullable<Json>,"financing"?: NonNullable<Json>,"google_ads"?: NonNullable<Json>,"landing"?: NonNullable<Json>,"quiet_hours"?: NonNullable<Json>,"recovery_cadence"?: NonNullable<Json>,"service_zips"?: (string)[],"services"?: NonNullable<Json>,"templates"?: NonNullable<Json>,"tenant_id"?: string,"tone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_settings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenants": {
                  Row: {
                    "ai_enabled": boolean,"created_at": string,"id": string,"name": string,"slug": string,"status": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_enabled"?: boolean,"created_at"?: string,"id"?: string,"name": string,"slug": string,"status"?: string,"timezone": string,"updated_at"?: string
                  }
                  Update: {
                    "ai_enabled"?: boolean,"created_at"?: string,"id"?: string,"name"?: string,"slug"?: string,"status"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"unrouted_messages": {
                  Row: {
                    "body": string,"created_at": string,"from_e164": string,"id": string,"payload": NonNullable<Json>,"reviewed_at": string | null,"to_e164": string,"twilio_sid": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"from_e164": string,"id"?: string,"payload"?: NonNullable<Json>,"reviewed_at"?: string | null,"to_e164": string,"twilio_sid": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"from_e164"?: string,"id"?: string,"payload"?: NonNullable<Json>,"reviewed_at"?: string | null,"to_e164"?: string,"twilio_sid"?: string
                  }
                  Relationships: [
                    
                  ]
                },"visit_reports": {
                  Row: {
                    "appointment_id": string | null,"author_user_id": string | null,"created_at": string,"customer_notes": string,"diagnosis": string,"id": string,"lead_id": string,"lost_reason": string | null,"next_date": string | null,"next_step": string | null,"objections": (string)[],"outcome": string,"quote_cents": number | null,"recommended": string,"tenant_id": string,"updated_at": string,"work": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"author_user_id"?: string | null,"created_at"?: string,"customer_notes"?: string,"diagnosis"?: string,"id"?: string,"lead_id": string,"lost_reason"?: string | null,"next_date"?: string | null,"next_step"?: string | null,"objections"?: (string)[],"outcome": string,"quote_cents"?: number | null,"recommended"?: string,"tenant_id": string,"updated_at"?: string,"work"?: string
                  }
                  Update: {
                    "appointment_id"?: string | null,"author_user_id"?: string | null,"created_at"?: string,"customer_notes"?: string,"diagnosis"?: string,"id"?: string,"lead_id"?: string,"lost_reason"?: string | null,"next_date"?: string | null,"next_step"?: string | null,"objections"?: (string)[],"outcome"?: string,"quote_cents"?: number | null,"recommended"?: string,"tenant_id"?: string,"updated_at"?: string,"work"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visit_reports_tenant_id_appointment_id_fkey"
      columns: ["tenant_id","appointment_id"]
isOneToOne: false
      referencedRelation: "appointment_requests"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "visit_reports_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visit_reports_tenant_id_lead_id_fkey"
      columns: ["tenant_id","lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            [_ in never]: never
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
