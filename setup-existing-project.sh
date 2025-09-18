#!/bin/bash

# BlockX Bridge - Setup for Existing Google Cloud Project
# This script sets up deployment for your existing GCP project

set -e

echo "🚀 BlockX Bridge - Setup for Existing Project"
echo "============================================="

# Check if gcloud is installed
if ! command -v gcloud &> /dev/null; then
    echo "❌ Google Cloud CLI is not installed."
    echo "Please install it from: https://cloud.google.com/sdk/docs/install"
    exit 1
fi

# Check if user is authenticated
if ! gcloud auth list --filter=status:ACTIVE --format="value(account)" | grep -q .; then
    echo "🔐 Please authenticate with Google Cloud first:"
    gcloud auth login
fi

# Show current project and available projects
echo "📋 Current project: $(gcloud config get-value project 2>/dev/null || echo 'None set')"
echo ""
echo "📋 Available projects:"
gcloud projects list --format="table(projectId,name)" --limit=10

# Get project ID from user
read -p "Enter your project ID: " PROJECT_ID

if [ -z "$PROJECT_ID" ]; then
    echo "❌ Project ID cannot be empty"
    exit 1
fi

echo "📁 Using project: $PROJECT_ID"

# Set project as active
gcloud config set project "$PROJECT_ID"

echo "🔧 Enabling required APIs..."

# Enable required APIs
gcloud services enable cloudbuild.googleapis.com
gcloud services enable run.googleapis.com
gcloud services enable containerregistry.googleapis.com
gcloud services enable cloudresourcemanager.googleapis.com

echo "👤 Creating service account..."

# Create service account
gcloud iam service-accounts create github-actions \
    --display-name="GitHub Actions Service Account" || {
    echo "⚠️  Service account might already exist. Continuing..."
}

# Grant necessary roles
echo "🔑 Granting permissions..."

gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:github-actions@$PROJECT_ID.iam.gserviceaccount.com" \
    --role="roles/run.admin"

gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:github-actions@$PROJECT_ID.iam.gserviceaccount.com" \
    --role="roles/storage.admin"

gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:github-actions@$PROJECT_ID.iam.gserviceaccount.com" \
    --role="roles/cloudbuild.builds.builder"

gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:github-actions@$PROJECT_ID.iam.gserviceaccount.com" \
    --role="roles/iam.serviceAccountUser"

# Create and download the service account key
echo "🔐 Creating service account key..."

KEY_FILE="github-actions-key.json"
gcloud iam service-accounts keys create "$KEY_FILE" \
    --iam-account="github-actions@$PROJECT_ID.iam.gserviceaccount.com"

echo ""
echo "✅ Setup completed successfully!"
echo ""
echo "📋 Next steps:"
echo "1. Add these secrets to your GitHub repository:"
echo "   - GCP_PROJECT_ID: $PROJECT_ID"
echo "   - GCP_SA_KEY: Copy the entire content of $KEY_FILE"
echo ""
echo "2. Push your code to trigger the first deployment"
echo ""
echo "3. Your app will be available at:"
echo "   https://blockx-bridge-[HASH]-us-central1.run.app"
echo ""
echo "🔐 Service account key saved to: $KEY_FILE"
echo "⚠️  Keep this file secure and don't commit it to version control!"
echo ""
echo "📚 For more details, see: DEPLOYMENT.md"
