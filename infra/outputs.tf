# Output values for reference after terraform apply

output "pages_project_name" {
  description = "Name of the Cloudflare Pages project"
  value       = cloudflare_pages_project.simlinks.name
}

output "pages_subdomain" {
  description = "Cloudflare Pages subdomain URL"
  value       = cloudflare_pages_project.simlinks.subdomain
}
