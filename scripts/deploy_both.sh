#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# CRM SALES — Coordinated Dual-Platform Deployment (Vercel + Cloudflare)
# Target Production URLs:
#   - Primary Vercel:     https://sales.cristianvaduva.com
#   - Target Cloudflare:  https://crm.cristianvaduva.com
# Backend:
#   - Shared Supabase (https://mmktsdtuyejqpbvohmep.supabase.co)
# ==============================================================================

EXECUTE_DEPLOY=false
SKIP_TESTS=false
ALLOW_DIRTY=false

for arg in "$@"; do
  case $arg in
    --execute)
      EXECUTE_DEPLOY=true
      shift
      ;;
    --skip-tests)
      SKIP_TESTS=true
      shift
      ;;
    --allow-dirty)
      ALLOW_DIRTY=true
      shift
      ;;
    --help|-h)
      echo "Usage: npm run deploy:both [-- --execute] [--skip-tests] [--allow-dirty]"
      echo ""
      echo "Modes & Flags:"
      echo "  (default)     Dry-run / Verification mode. Audits branches, configs, and builds without deploying."
      echo "  --execute     Explicitly authorized deployment mode. Deploys to Vercel and Cloudflare sequentially."
      echo "  --skip-tests  Skip vitest test suite execution during pre-flight checks."
      echo "  --allow-dirty Override safety refusal when working tree contains uncommitted files."
      exit 0
      ;;
  esac
done

echo "======================================================================"
echo "CRM SALES — COORDINATED DUAL-PLATFORM DEPLOYMENT"
echo "======================================================================"
echo "Execution Mode: $([ "$EXECUTE_DEPLOY" = true ] && echo "LIVE PRODUCTION DEPLOYMENT" || echo "DRY-RUN / AUDIT MODE")"
echo "Timestamp:      $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
echo ""

# ------------------------------------------------------------------------------
# STEP 1: VERIFY REPOSITORY AND BRANCH
# ------------------------------------------------------------------------------
echo "==> [1/7] Verifying repository and Git branch..."
CURRENT_BRANCH=$(git branch --show-current || echo "detached")
COMMIT_HASH=$(git rev-parse HEAD || echo "unknown")
COMMIT_SHORT=$(git rev-parse --short HEAD || echo "unknown")
REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || pwd)

echo "    Repository:  $REPO_ROOT"
echo "    Branch:      $CURRENT_BRANCH"
echo "    Commit:      $COMMIT_SHORT ($COMMIT_HASH)"

if [ "$CURRENT_BRANCH" != "main" ]; then
  echo "⚠️  WARNING: Current branch is '$CURRENT_BRANCH' (expected 'main')."
  if [ "$EXECUTE_DEPLOY" = true ]; then
    read -p "Deploy from branch '$CURRENT_BRANCH'? (y/N) " confirm
    if [[ ! "$confirm" =~ ^[Yy]$ ]]; then
      echo "Aborted by user."
      exit 1
    fi
  fi
fi

# ------------------------------------------------------------------------------
# STEP 2: VERIFY GIT TREE STATE & ENFORCE CLEAN SOURCE REVISION
# ------------------------------------------------------------------------------
echo "==> [2/7] Checking Git working tree state..."
DIRTY_FILES=$(git status --porcelain)
if [ -n "$DIRTY_FILES" ]; then
  echo "⚠️  Working tree contains uncommitted modifications or untracked files:"
  echo "$DIRTY_FILES" | head -n 15
  DIRTY_COUNT=$(echo "$DIRTY_FILES" | wc -l | tr -d ' ')
  if [ "$DIRTY_COUNT" -gt 15 ]; then
    echo "    (... and $((DIRTY_COUNT - 15)) more file(s))"
  fi
  echo ""

  if [ "$EXECUTE_DEPLOY" = true ]; then
    if [ "$ALLOW_DIRTY" = false ]; then
      echo "❌ LIVE DEPLOYMENT REFUSED: Working tree is not clean."
      echo ""
      echo "Reason: Live deployment uploads the local filesystem. Uncommitted changes and"
      echo "untracked files would be deployed to production, breaking version consistency"
      echo "and provenance with Git commit $COMMIT_SHORT."
      echo ""
      echo "Remedy:"
      echo "  1. Review your working tree changes (git status / git diff)."
      echo "  2. Commit the approved changes to Git (git add ... && git commit -m ...)."
      echo "  3. Re-run 'npm run deploy:both -- --execute'."
      echo ""
      echo "To override this safety refusal only in an emergency, pass --allow-dirty:"
      echo "  npm run deploy:both -- --execute --allow-dirty"
      exit 1
    else
      echo "⚠️  CRITICAL DANGER / UNSAFE OVERRIDE: --allow-dirty was specified."
      echo "    Uncommitted files and modifications will be packaged into live production."
      echo "    WARNING: THIS IS UNSAFE AND DESTROYS REPRODUCIBILITY AND PROVENANCE."
      echo "    THIS IS NEVER THE RECOMMENDED RELEASE PATH."
      read -p "Type 'I_ACCEPT_UNSAFE_DIRTY_DEPLOYMENT' to proceed anyway: " dirty_confirm
      if [ "$dirty_confirm" != "I_ACCEPT_UNSAFE_DIRTY_DEPLOYMENT" ]; then
        echo "Aborted by user."
        exit 1
      fi
    fi
  else
    echo "ℹ️  Dry-run audit note: In live execution mode, uncommitted changes will be rejected"
    echo "   unless committed to Git or explicitly overridden with --allow-dirty."
  fi
else
  echo "    ✓ Git working tree is clean. Deploying exact reviewed commit: $COMMIT_SHORT."
fi

# ------------------------------------------------------------------------------
# STEP 3: VERIFY PLATFORM CONFIGURATIONS
# ------------------------------------------------------------------------------
echo "==> [3/7] Verifying deployment configurations..."
[ -f "vercel.json" ] || { echo "❌ ERROR: vercel.json is missing."; exit 1; }
[ -f "wrangler.jsonc" ] || { echo "❌ ERROR: wrangler.jsonc is missing."; exit 1; }
[ -f "open-next.config.ts" ] || { echo "❌ ERROR: open-next.config.ts is missing."; exit 1; }
echo "    ✓ vercel.json detected."
echo "    ✓ wrangler.jsonc detected."
echo "    ✓ open-next.config.ts detected."

# ------------------------------------------------------------------------------
# STEP 4: PRE-FLIGHT TESTS & LINTING
# ------------------------------------------------------------------------------
if [ "$SKIP_TESTS" = false ]; then
  echo "==> [4/7] Running pre-flight test suite & linter..."
  echo "    Running vitest..."
  npm run test
  echo "    Running linter..."
  npm run lint
else
  echo "==> [4/7] Skipping tests (--skip-tests flag passed)..."
fi

# ------------------------------------------------------------------------------
# STEP 5: PRODUCTION BUILDS
# ------------------------------------------------------------------------------
echo "==> [5/7] Building production artifacts for both platforms..."

echo "    [A] Building Next.js application (Vercel target)..."
npm run build

echo "    [B] Building OpenNext Cloudflare Worker bundle..."
# Prefer Node 22 if installed via Homebrew to satisfy Wrangler v4 requirements
if [ -d "/opt/homebrew/opt/node@22/bin" ]; then
  PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx opennextjs-cloudflare build
else
  npx opennextjs-cloudflare build
fi

[ -f ".open-next/worker.js" ] || { echo "❌ ERROR: .open-next/worker.js was not generated."; exit 1; }
echo "    ✓ Both build artifacts verified."

# ------------------------------------------------------------------------------
# STEP 6: COORDINATED DEPLOYMENT
# ------------------------------------------------------------------------------
if [ "$EXECUTE_DEPLOY" = false ]; then
  echo ""
  echo "======================================================================"
  echo "✅ DRY-RUN PRE-FLIGHT AUDIT PASSED"
  echo "======================================================================"
  echo "Both Vercel and Cloudflare bundles built successfully from commit $COMMIT_SHORT."
  echo ""
  echo "To execute the coordinated live deployment after reviewing changes:"
  echo "  npm run deploy:both -- --execute"
  echo ""
  echo "Safety reminder: Live deployment requires prior explicit user authorization"
  echo "and a clean working tree."
  exit 0
fi

echo "==> [6/7] EXECUTING COORDINATED DEPLOYMENT..."
VERCEL_STATUS="SKIPPED"
CLOUDFLARE_STATUS="SKIPPED"

# --- Deploy Vercel ---
echo ""
echo "--- [6.1] Deploying to Vercel (https://sales.cristianvaduva.com) ---"
if npx vercel deploy --prod --yes; then
  VERCEL_STATUS="SUCCESS"
  echo "✓ Vercel deployment succeeded."
else
  VERCEL_STATUS="FAILED"
  echo "❌ Vercel deployment failed."
  echo "⛔ ABORTING: Cloudflare deployment will NOT start because Vercel deployment failed."
  echo "   This prevents leaving the two production platforms in an unsynchronized, split-brain state."
  echo ""
  echo "======================================================================"
  echo "DEPLOYMENT SUMMARY REPORT"
  echo "======================================================================"
  echo "Source Commit:       $COMMIT_SHORT ($COMMIT_HASH)"
  echo "Vercel Instance:     FAILED"
  echo "Cloudflare Instance: SKIPPED (Aborted due to Vercel deployment failure)"
  echo ""
  echo "❌ DEPLOYMENT HALTED: Fix Vercel deployment before attempting coordinated release."
  exit 1
fi

# --- Deploy Cloudflare ---
echo ""
echo "--- [6.2] Deploying to Cloudflare (https://crm.cristianvaduva.com) ---"
cf_deploy_exit=0
if [ -d "/opt/homebrew/opt/node@22/bin" ]; then
  PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx opennextjs-cloudflare deploy || cf_deploy_exit=$?
else
  npx opennextjs-cloudflare deploy || cf_deploy_exit=$?
fi

if [ "$cf_deploy_exit" -eq 0 ]; then
  CLOUDFLARE_STATUS="SUCCESS"
  echo "✓ Cloudflare deployment succeeded."
else
  CLOUDFLARE_STATUS="FAILED"
  echo "❌ Cloudflare deployment failed (exit code $cf_deploy_exit)."
fi

# ------------------------------------------------------------------------------
# STEP 7: HEALTH CHECKS & REPORTING
# ------------------------------------------------------------------------------
echo ""
echo "==> [7/7] Post-deployment health verification..."

check_health() {
  local url="$1"
  local name="$2"
  echo -n "    Testing $name ($url)... "
  local code
  code=$(curl -s -o /dev/null -w "%{http_code}" --connect-timeout 8 "$url" || echo "ERR")
  if [ "$code" = "200" ] || [ "$code" = "307" ] || [ "$code" = "308" ]; then
    echo "OK (HTTP $code)"
  else
    echo "WARNING (HTTP $code)"
  fi
}

check_health "https://sales.cristianvaduva.com/login" "Vercel Instance"
check_health "https://crm.cristianvaduva.com/login" "Cloudflare Instance"

echo ""
echo "======================================================================"
echo "DEPLOYMENT SUMMARY REPORT"
echo "======================================================================"
echo "Source Commit:       $COMMIT_SHORT ($COMMIT_HASH)"
echo "Vercel Instance:     $VERCEL_STATUS"
echo "Cloudflare Instance: $CLOUDFLARE_STATUS"
echo ""

if [ "$VERCEL_STATUS" = "SUCCESS" ] && [ "$CLOUDFLARE_STATUS" = "SUCCESS" ]; then
  echo "🎉 SUCCESS: Both platforms deployed successfully and are running in sync."
  exit 0
elif [ "$VERCEL_STATUS" = "SUCCESS" ] && [ "$CLOUDFLARE_STATUS" = "FAILED" ]; then
  echo "⚠️  PARTIAL FAILURE: Vercel deployed, but Cloudflare deployment failed."
  echo "    Cloudflare remains on its previous deployment version."
  echo ""
  echo "    Rollback procedure for Vercel:"
  echo "      - Run: npx vercel rollback"
  echo "      - Or via Dashboard: https://vercel.com -> CRM SALES -> Deployments -> Rollback"
  echo "    NOTE: Rollback was NOT automatically executed."
  exit 2
elif [ "$VERCEL_STATUS" = "FAILED" ] && [ "$CLOUDFLARE_STATUS" = "SUCCESS" ]; then
  echo "⚠️  PARTIAL FAILURE: Cloudflare deployed, but Vercel deployment failed."
  echo "    Vercel remains on its previous deployment version."
  echo ""
  echo "    Rollback procedure for Cloudflare:"
  echo "      - Run: npx wrangler rollback"
  echo "      - Or via Dashboard: Cloudflare Dashboard -> Workers -> crm-platform -> Deployments"
  echo "    NOTE: Rollback was NOT automatically executed."
  exit 3
else
  echo "❌ TOTAL FAILURE: Both deployments failed."
  exit 1
fi
