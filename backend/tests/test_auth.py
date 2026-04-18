"""Auth endpoints testing - register, login, me, logout"""
import pytest
import requests

class TestAuthEndpoints:
    """Authentication flow tests"""

    def test_health_check(self, base_url, api_client):
        """Verify API is accessible"""
        response = api_client.get(f"{base_url}/api/")
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "ok"

    def test_register_new_user(self, base_url, api_client):
        """Register a new user and verify response"""
        import uuid
        email = f"test_{uuid.uuid4().hex[:8]}@example.com"
        response = api_client.post(
            f"{base_url}/api/auth/register",
            json={"email": email, "password": "testpass123", "name": "Test User"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert "user" in data
        assert data["user"]["email"] == email
        assert data["user"]["role"] == "user"

    def test_register_duplicate_email(self, base_url, api_client):
        """Registering with existing email should fail"""
        response = api_client.post(
            f"{base_url}/api/auth/register",
            json={"email": "admin@animex.pro", "password": "test123", "name": "Duplicate"}
        )
        assert response.status_code == 400

    def test_register_invalid_email(self, base_url, api_client):
        """Invalid email format should fail"""
        response = api_client.post(
            f"{base_url}/api/auth/register",
            json={"email": "notanemail", "password": "test123", "name": "Test"}
        )
        assert response.status_code == 422

    def test_register_short_password(self, base_url, api_client):
        """Password < 6 chars should fail"""
        response = api_client.post(
            f"{base_url}/api/auth/register",
            json={"email": "test@example.com", "password": "123", "name": "Test"}
        )
        assert response.status_code == 422

    def test_login_admin_success(self, base_url, api_client):
        """Admin login with correct credentials"""
        response = api_client.post(
            f"{base_url}/api/auth/login",
            json={"email": "admin@animex.pro", "password": "admin123"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["user"]["role"] == "admin"
        assert data["user"]["email"] == "admin@animex.pro"

    def test_login_wrong_password(self, base_url, api_client):
        """Login with wrong password should fail"""
        response = api_client.post(
            f"{base_url}/api/auth/login",
            json={"email": "admin@animex.pro", "password": "wrongpassword"}
        )
        assert response.status_code == 401

    def test_login_nonexistent_user(self, base_url, api_client):
        """Login with non-existent email should fail"""
        response = api_client.post(
            f"{base_url}/api/auth/login",
            json={"email": "nonexistent@example.com", "password": "test123"}
        )
        assert response.status_code == 401

    def test_me_with_valid_token(self, base_url, api_client, admin_token):
        """GET /api/auth/me with valid Bearer token"""
        response = api_client.get(
            f"{base_url}/api/auth/me",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["email"] == "admin@animex.pro"
        assert data["role"] == "admin"
        assert "password_hash" not in data

    def test_me_without_token(self, base_url, api_client):
        """GET /api/auth/me without token should fail"""
        response = api_client.get(f"{base_url}/api/auth/me")
        assert response.status_code == 401

    def test_me_with_invalid_token(self, base_url, api_client):
        """GET /api/auth/me with invalid token should fail"""
        response = api_client.get(
            f"{base_url}/api/auth/me",
            headers={"Authorization": "Bearer invalid_token_here"}
        )
        assert response.status_code == 401

    def test_logout(self, base_url, api_client, user_token):
        """POST /api/auth/logout"""
        response = api_client.post(
            f"{base_url}/api/auth/logout",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") is True
