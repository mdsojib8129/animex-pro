import pytest
import requests
import os

@pytest.fixture(scope="session")
def base_url():
    """Base URL from environment"""
    url = os.environ.get('EXPO_PUBLIC_BACKEND_URL', '').rstrip('/')
    if not url:
        pytest.fail("EXPO_PUBLIC_BACKEND_URL not set")
    return url

@pytest.fixture(scope="session")
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session

@pytest.fixture(scope="session")
def admin_token(base_url, api_client):
    """Admin authentication token"""
    try:
        response = api_client.post(
            f"{base_url}/api/auth/login",
            json={"email": "admin@animex.pro", "password": "admin123"}
        )
        if response.status_code != 200:
            pytest.skip(f"Admin login failed: {response.status_code}")
        data = response.json()
        return data.get("access_token")
    except Exception as e:
        pytest.skip(f"Admin login error: {e}")

@pytest.fixture(scope="session")
def user_token(base_url, api_client):
    """Regular user token (creates test user if needed)"""
    try:
        # Try login first
        response = api_client.post(
            f"{base_url}/api/auth/login",
            json={"email": "testuser@animex.pro", "password": "testpass123"}
        )
        if response.status_code == 200:
            return response.json().get("access_token")
        
        # Register if not exists
        response = api_client.post(
            f"{base_url}/api/auth/register",
            json={
                "email": "testuser@animex.pro",
                "password": "testpass123",
                "name": "Test User"
            }
        )
        if response.status_code in [200, 201]:
            return response.json().get("access_token")
        
        pytest.skip(f"User creation failed: {response.status_code}")
    except Exception as e:
        pytest.skip(f"User auth error: {e}")
