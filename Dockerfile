# Use Node.js 20 Alpine for compatibility with newer packages
FROM node:20-alpine AS builder

# Set environment variables for build time
ENV VITE_SQUID_INTEGRATOR_ID=blockx-a3a88867-1a02-48d7-9d2d-1078b86fe0b4

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json yarn.lock ./

# Install dependencies
RUN yarn install 

# Copy source code
COPY . .

# Build the application
RUN yarn build

# Production stage
FROM nginx:alpine

# Copy built assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 8080

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
