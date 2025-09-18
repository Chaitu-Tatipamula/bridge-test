# 🚀 Quick Start: Deploy to Google Cloud

## ⚡ Setup Options

### **Option 1: Use Existing Project (Editor Role) - RECOMMENDED**
```bash
./setup-editor-role.sh
```
**Use this if you have `roles/editor` permissions** (most common)

### **Option 2: Use Existing Project (Full Admin)**
```bash
./setup-existing-project.sh
```
**Use this if you have `roles/owner` or `roles/resourcemanager.projectIamAdmin`**

### **Option 3: Create New Project**
```bash
./setup-gcp.sh
```

## 📋 What This Does

1. **Uses/Creates** a Google Cloud project
2. **Enables** required APIs (Cloud Run, Cloud Build, Container Registry)
3. **Sets up** authentication for GitHub Actions
4. **Configures** automated deployment pipeline

## 🔑 Required GitHub Secrets

After running the setup script, add these to your GitHub repository:

1. Go to `Settings` → `Secrets and variables` → `Actions`
2. Add this secret:
   - `GCP_PROJECT_ID`: Your project ID

## 🚀 Deploy

1. **Push** your code to `main` or `master` branch
2. **GitHub Actions** automatically builds and deploys
3. **Your app** is live at the provided URL

## 📊 Check Status

```bash
./check-deployment.sh
```

## 📚 Full Documentation

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed instructions.

## 🆘 Need Help?

- Check GitHub Actions logs for deployment issues
- Verify Google Cloud project setup
- Ensure you have the right permissions
- Review the detailed deployment guide
