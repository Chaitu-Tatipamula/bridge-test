#!/bin/bash

# BlockX Bridge - Setup for Editor Role
# This script sets up deployment using your personal credentials

set -e

echo "🚀 BlockX Bridge - Setup for Editor Role"
echo "========================================"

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

# Enable required APIs (this should work with editor role)
gcloud services enable cloudbuild.googleapis.com
gcloud services enable run.googleapis.com
gcloud services enable containerregistry.googleapis.com
gcloud services enable cloudresourcemanager.googleapis.com

echo "🔐 Setting up application default credentials..."

# Set up application default credentials for GitHub Actions
gcloud auth application-default login

echo ""
echo "✅ Setup completed successfully!"
echo ""
echo "📋 Next steps:"
echo "1. Add this secret to your GitHub repository:"
echo "   - GCP_PROJECT_ID: $PROJECT_ID"
echo ""
echo "2. IMPORTANT: You need to manually authenticate GitHub Actions:"
echo "   - Go to your GitHub repository"
echo "   - Go to Settings → Actions → General"
echo "   - Scroll down to 'Workflow permissions'"
echo "   - Select 'Read and write permissions'"
echo "   - Check 'Allow GitHub Actions to create and approve pull requests'"
echo "   - Save"
echo ""
echo "3. Push your code to trigger the first deployment"
echo ""
echo "4. Your app will be available at:"
echo "   https://blockx-bridge-[HASH]-us-central1.run.app"
echo ""
echo "⚠️  Note: This method uses your personal credentials."
echo "   Make sure you're comfortable with this approach."
echo ""
echo "📚 For more details, see: DEPLOYMENT.md"
echo ""
echo "🔄 Alternative: Use the 'deploy-simple.yml' workflow file"
echo "   which is designed to work with editor role permissions."
