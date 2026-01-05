# Cloudflare Pages project for Tevm SimLinks

resource "cloudflare_pages_project" "simlinks" {
  account_id        = var.cloudflare_account_id
  name              = var.project_name
  production_branch = var.production_branch

  source {
    type = "github"

    config {
      owner                         = var.github_owner
      repo_name                     = var.github_repo
      production_branch             = var.production_branch
      pr_comments_enabled           = true
      deployments_enabled           = true
      production_deployment_enabled = true
    }
  }

  build_config {
    build_command   = "pnpm install && pnpm build"
    destination_dir = "dist"
    root_dir        = "/"
  }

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

# Optional: KV namespace for caching simulation results
# Uncomment when caching is implemented
#
# resource "cloudflare_workers_kv_namespace" "simlinks_cache" {
#   account_id = var.cloudflare_account_id
#   title      = "${var.project_name}-cache"
# }
