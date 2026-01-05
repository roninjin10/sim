# Input variables for Cloudflare deployment

variable "cloudflare_account_id" {
  description = "Cloudflare account ID"
  type        = string
  sensitive   = true
}

variable "cloudflare_api_token" {
  description = "Cloudflare API token with Pages edit permissions"
  type        = string
  sensitive   = true
}

variable "project_name" {
  description = "Cloudflare Pages project name"
  type        = string
  default     = "simlinks"
}

variable "production_branch" {
  description = "Branch name for production deployments"
  type        = string
  default     = "main"
}
