# Output values for reference after terraform apply

output "pages_project_name" {
  description = "Name of the Cloudflare Pages project"
  value       = cloudflare_pages_project.simlinks.name
}

output "pages_subdomain" {
  description = "Cloudflare Pages subdomain URL"
  value       = cloudflare_pages_project.simlinks.subdomain
}

output "pages_domains" {
  description = "Domains associated with the Pages project"
  value       = cloudflare_pages_project.simlinks.domains
}

# Uncomment when KV namespace is enabled
# output "kv_namespace_id" {
#   description = "ID of the KV namespace for caching"
#   value       = cloudflare_workers_kv_namespace.simlinks_cache.id
# }
