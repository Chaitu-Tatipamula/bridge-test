# 🚀 Google Cloud Deployment Guide

This guide will help you deploy your BlockX Bridge app to Google Cloud Platform with automated CI/CD deployment.

## 📋 Prerequisites

1. **Google Cloud Account** with billing enabled
2. **GitHub Repository** with your code
3. **Google Cloud CLI** installed locally (optional, for manual deployment)

## 🔧 Step 1: Google Cloud Setup

### 1.1 Create a New Project
```bash
# Create a new project (replace with your desired project name)
gcloud projects create blockx-bridge-[YOUR-UNIQUE-ID]

# Set the project as active
gcloud config set project blockx-bridge-[YOUR-UNIQUE-ID]

# Enable required APIs
gcloud services enable cloudbuild.googleapis.com
gcloud services enable run.googleapis.com
gcloud services enable containerregistry.googleapis.com
gcloud services enable cloudresourcemanager.googleapis.com
```

### 1.2 Create Service Account
```bash
# Create a service account for GitHub Actions
gcloud iam service-accounts create github-actions \
  --display-name="GitHub Actions Service Account"

# Grant necessary roles
gcloud projects add-iam-policy-binding blockx-bridge-[YOUR-UNIQUE-ID] \
  --member="serviceAccount:github-actions@blockx-bridge-[YOUR-UNIQUE-ID].iam.gserviceaccount.com" \
  --role="roles/run.admin"

gcloud projects add-iam-policy-binding blockx-bridge-[YOUR-UNIQUE-ID] \
  --member="serviceAccount:github-actions@blockx-bridge-[YOUR-UNIQUE-ID].iam.gserviceaccount.com" \
  --role="roles/storage.admin"

gcloud projects add-iam-policy-binding blockx-bridge-[YOUR-UNIQUE-ID] \
  --member="serviceAccount:github-actions@blockx-bridge-[YOUR-UNIQUE-ID].iam.gserviceaccount.com" \
  --role="roles/cloudbuild.builds.builder"

gcloud projects add-iam-policy-binding blockx-bridge-[YOUR-UNIQUE-ID] \
  --member="serviceAccount:github-actions@blockx-bridge-[YOUR-UNIQUE-ID].iam.gserviceaccount.com" \
  --role="roles/iam.serviceAccountUser"

# Create and download the service account key
gcloud iam service-accounts keys create ~/github-actions-key.json \
  --iam-account=github-actions@blockx-bridge-[YOUR-UNIQUE-ID].iam.gserviceaccount.com
```

## 🔑 Step 2: GitHub Secrets Configuration

Add these secrets to your GitHub repository (`Settings` → `Secrets and variables` → `Actions`):

1. **`GCP_PROJECT_ID`**: Your Google Cloud project ID (e.g., `blockx-bridge-[YOUR-UNIQUE-ID]`)
2. **`GCP_SA_KEY`**: The entire content of the `github-actions-key.json` file

## 🚀 Step 3: Deploy

### Option A: Automatic Deployment (Recommended)
1. Push your code to the `main` or `master` branch
2. GitHub Actions will automatically:
   - Build your Docker image
   - Push to Google Container Registry
   - Deploy to Cloud Run
   - Provide you with the service URL

### Option B: Manual Deployment
```bash
# Build and deploy manually
gcloud run deploy blockx-bridge \
  --image gcr.io/[PROJECT-ID]/blockx-bridge:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080
```

## 🌐 Access Your App

After deployment, your app will be available at:
```
https://blockx-bridge-[HASH]-[REGION].run.app
```

## 📊 Monitoring and Logs

### View Logs
```bash
# Cloud Run logs
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=blockx-bridge" --limit=50

# Build logs
gcloud builds log [BUILD_ID]
```

### Monitor Performance
- Visit [Google Cloud Console](https://console.cloud.google.com)
- Navigate to Cloud Run → blockx-bridge
- View metrics, logs, and performance data

## 🔄 Update and Redeploy

Every time you push to your main branch, the app will automatically:
1. Build a new Docker image
2. Deploy to Cloud Run
3. Update the service with zero downtime

## 🛠️ Troubleshooting

### Common Issues

1. **Build Fails**: Check the GitHub Actions logs for build errors
2. **Permission Denied**: Ensure the service account has the correct IAM roles
3. **Service Unavailable**: Check if the Cloud Run service is running and healthy

### Useful Commands
```bash
# Check service status
gcloud run services describe blockx-bridge --region us-central1

# View recent deployments
gcloud run revisions list --service blockx-bridge --region us-central1

# Check IAM permissions
gcloud projects get-iam-policy blockx-bridge-[YOUR-UNIQUE-ID]
```

## 💰 Cost Optimization

- **Cloud Run**: Pay only for actual usage (scales to zero)
- **Container Registry**: First 500MB free, then $0.026 per GB per month
- **Cloud Build**: 120 build-minutes free per day

## 🔒 Security Best Practices

1. **Service Account**: Use minimal required permissions
2. **HTTPS**: All traffic is automatically encrypted
3. **Authentication**: Consider adding authentication if needed
4. **Secrets**: Store sensitive data in Google Secret Manager

## 📞 Support

- [Google Cloud Documentation](https://cloud.google.com/docs)
- [Cloud Run Documentation](https://cloud.google.com/run/docs)
- [GitHub Actions Documentation](https://docs.github.com/en/actions)
