#!/bin/bash

echo "🧪 Testing Pluto Notification System"
echo "====================================="

# Test 1: Check server is running
echo "📡 Testing if server is running..."
curl -s http://localhost:8080/api/notifications/push-token-stats | jq '.' 2>/dev/null || echo "❌ Server not responding or jq not installed"

echo ""
echo "📤 Sending broadcast notification..."

# Test 2: Send broadcast notification
response=$(curl -s -X POST http://localhost:8080/api/notifications/broadcast \
  -H "Content-Type: application/json" \
  -d @test-notification.json)

echo "📋 Server Response:"
echo "$response" | jq '.' 2>/dev/null || echo "$response"

echo ""
echo "📱 Check your device for the notification!"
echo "If you don't receive it, check your server logs for error messages."