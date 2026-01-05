# Cloudflare Worker deployment for Tevm SimLinks
# Deploys on every `terraform apply` via wrangler

resource "terraform_data" "build_and_deploy" {
  # Trigger on any source file change
  triggers_replace = {
    always_run = timestamp()
  }

  provisioner "local-exec" {
    working_dir = "${path.module}/.."
    command     = "pnpm build && pnpm wrangler pages deploy dist --project-name ${var.project_name} --branch main"
    environment = {
      CLOUDFLARE_API_TOKEN  = var.cloudflare_api_token
      CLOUDFLARE_ACCOUNT_ID = var.cloudflare_account_id
    }
  }
}

# Pages project must exist first
resource "cloudflare_pages_project" "simlinks" {
  account_id        = var.cloudflare_account_id
  name              = var.project_name
  production_branch = "main"

  deployment_configs {
    production {
      environment_variables = {
        NODE_VERSION = "22"
      }
      compatibility_date  = "2024-12-01"
      compatibility_flags = ["nodejs_compat"]
    }

    preview {
      environment_variables = {
        NODE_VERSION = "22"
      }
      compatibility_date  = "2024-12-01"
      compatibility_flags = ["nodejs_compat"]
    }
  }
}
