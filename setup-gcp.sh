#!/bin/bash

# BlockX Bridge - Google Cloud Setup Script
# This script will help you set up your Google Cloud project for deployment

set -e

echo "🚀 BlockX Bridge - Google Cloud Setup"
echo "====================================="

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

# Get project ID from user or use existing
echo "📁 Google Cloud Project Setup"
echo "============================="
echo "1. Use existing project"
echo "2. Create new project"
read -p "Choose option (1 or 2): " PROJECT_OPTION

if [ "$PROJECT_OPTION" = "2" ]; then
    # Create new project
    read -p "Enter your desired project ID (e.g., blockx-bridge-123): " PROJECT_ID
    
    if [ -z "$PROJECT_ID" ]; then
        echo "❌ Project ID cannot be empty"
        exit 1
    fi
    
    echo "📁 Creating project: $PROJECT_ID"
    
    # Create project
    gcloud projects create "$PROJECT_ID" --name="BlockX Bridge" || {
        echo "⚠️  Project might already exist or there was an error. Continuing..."
    }
else
    # Use existing project
    echo "📋 Available projects:"
    gcloud projects list --format="table(projectId,name)" --limit=10
    
    read -p "Enter your existing project ID: " PROJECT_ID
    
    if [ -z "$PROJECT_ID" ]; then
        echo "❌ Project ID cannot be empty"
        exit 1
    fi
    
    echo "📁 Using existing project: $PROJECT_ID"
fi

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
