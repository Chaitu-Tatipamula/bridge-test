#!/bin/bash

# BlockX Bridge - Deployment Status Check
# This script checks the status of your deployed service

set -e

echo "🔍 BlockX Bridge - Deployment Status Check"
echo "=========================================="

# Check if gcloud is installed
if ! command -v gcloud &> /dev/null; then
    echo "❌ Google Cloud CLI is not installed."
    echo "Please install it from: https://cloud.google.com/sdk/docs/install"
    exit 1
fi

# Get project ID from user or use current project
read -p "Enter your project ID (or press Enter to use current): " PROJECT_ID

if [ -z "$PROJECT_ID" ]; then
    PROJECT_ID=$(gcloud config get-value project 2>/dev/null)
    if [ -z "$PROJECT_ID" ]; then
        echo "❌ No project ID provided and no current project set"
        exit 1
    fi
    echo "Using current project: $PROJECT_ID"
else
    gcloud config set project "$PROJECT_ID"
fi

echo ""
echo "📊 Checking service status..."

# Check if service exists
if gcloud run services describe blockx-bridge --region us-central1 --format="value(metadata.name)" 2>/dev/null | grep -q "blockx-bridge"; then
    echo "✅ Service 'blockx-bridge' found"
    
    # Get service details
    echo ""
    echo "📋 Service Details:"
    echo "=================="
    
    # Get service URL
    SERVICE_URL=$(gcloud run services describe blockx-bridge --region us-central1 --format="value(status.url)")
    echo "🌐 Service URL: $SERVICE_URL"
    
    # Get latest revision
    LATEST_REVISION=$(gcloud run revisions list --service blockx-bridge --region us-central1 --limit=1 --format="value(metadata.name)")
    echo "🔄 Latest Revision: $LATEST_REVISION"
    
    # Get service status
    SERVICE_STATUS=$(gcloud run services describe blockx-bridge --region us-central1 --format="value(status.conditions[0].status)")
    echo "📈 Status: $SERVICE_STATUS"
    
    # Get recent deployments
    echo ""
    echo "📅 Recent Deployments:"
    echo "====================="
    gcloud run revisions list --service blockx-bridge --region us-central1 --limit=5 --format="table(metadata.name,metadata.creationTimestamp,status.conditions[0].status)"
    
    echo ""
    echo "🔗 Access your app at: $SERVICE_URL"
    
else
    echo "❌ Service 'blockx-bridge' not found in project $PROJECT_ID"
    echo ""
    echo "💡 To deploy your service:"
    echo "1. Make sure you've set up GitHub Actions (see DEPLOYMENT.md)"
    echo "2. Push your code to the main branch"
    echo "3. Check GitHub Actions for deployment status"
fi

echo ""
echo "📚 For more information, see: DEPLOYMENT.md"
