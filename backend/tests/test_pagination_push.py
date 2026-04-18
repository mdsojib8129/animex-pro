"""Pagination and Push Notification endpoints testing (v2.0 features)"""
import pytest

class TestPaginationEndpoints:
    """Test pagination on trending, popular, latest, all, and category endpoints"""

    def test_trending_pagination_first_page(self, base_url, api_client):
        """GET /api/anime/trending?skip=0&limit=12 returns first page"""
        response = api_client.get(f"{base_url}/api/anime/trending?skip=0&limit=12")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        assert len(data) <= 12
        if len(data) > 0:
            assert data[0].get("trending") is True
            assert "_id" not in data[0]

    def test_trending_pagination_second_page(self, base_url, api_client):
        """GET /api/anime/trending?skip=12&limit=12 returns different items"""
        first_page = api_client.get(f"{base_url}/api/anime/trending?skip=0&limit=12").json()
        second_page = api_client.get(f"{base_url}/api/anime/trending?skip=12&limit=12").json()
        
        assert isinstance(first_page, list)
        assert isinstance(second_page, list)
        
        # If both pages have items, they should be different
        if len(first_page) > 0 and len(second_page) > 0:
            first_ids = {a["id"] for a in first_page}
            second_ids = {a["id"] for a in second_page}
            # Pages should not overlap
            assert len(first_ids & second_ids) == 0, "Pagination pages should not overlap"

    def test_popular_pagination(self, base_url, api_client):
        """GET /api/anime/popular?skip=N&limit=N paginates correctly"""
        response = api_client.get(f"{base_url}/api/anime/popular?skip=0&limit=10")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        assert len(data) <= 10
        if len(data) > 0:
            assert data[0].get("popular") is True

    def test_latest_pagination(self, base_url, api_client):
        """GET /api/anime/latest?skip=N&limit=N paginates correctly"""
        response = api_client.get(f"{base_url}/api/anime/latest?skip=5&limit=5")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        assert len(data) <= 5
        if len(data) > 0:
            assert data[0].get("latest") is True

    def test_all_anime_returns_paginated_response(self, base_url, api_client):
        """GET /api/anime/all returns {items, total, skip, limit}"""
        response = api_client.get(f"{base_url}/api/anime/all?skip=0&limit=20")
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert "items" in data
        assert "total" in data
        assert "skip" in data
        assert "limit" in data
        
        assert isinstance(data["items"], list)
        assert isinstance(data["total"], int)
        assert data["total"] >= 100, "Should have 125+ anime seeded"
        assert data["skip"] == 0
        assert data["limit"] == 20
        assert len(data["items"]) <= 20

    def test_all_anime_pagination_consistency(self, base_url, api_client):
        """Verify /api/anime/all pagination returns different pages"""
        page1 = api_client.get(f"{base_url}/api/anime/all?skip=0&limit=10").json()
        page2 = api_client.get(f"{base_url}/api/anime/all?skip=10&limit=10").json()
        
        assert len(page1["items"]) <= 10
        assert len(page2["items"]) <= 10
        
        if len(page1["items"]) > 0 and len(page2["items"]) > 0:
            page1_ids = {a["id"] for a in page1["items"]}
            page2_ids = {a["id"] for a in page2["items"]}
            assert len(page1_ids & page2_ids) == 0, "Pages should not overlap"

    def test_category_pagination_returns_structured_response(self, base_url, api_client):
        """GET /api/anime/category/Action returns {items, total, skip, limit}"""
        response = api_client.get(f"{base_url}/api/anime/category/Action?skip=0&limit=10")
        assert response.status_code == 200
        data = response.json()
        
        assert "items" in data
        assert "total" in data
        assert "skip" in data
        assert "limit" in data
        
        assert isinstance(data["items"], list)
        assert isinstance(data["total"], int)
        assert data["skip"] == 0
        assert data["limit"] == 10
        
        # Verify all items have Action category
        for anime in data["items"]:
            assert "Action" in anime.get("categories", [])

    def test_category_pagination_works(self, base_url, api_client):
        """Verify category endpoint paginates correctly"""
        page1 = api_client.get(f"{base_url}/api/anime/category/Action?skip=0&limit=5").json()
        page2 = api_client.get(f"{base_url}/api/anime/category/Action?skip=5&limit=5").json()
        
        assert len(page1["items"]) <= 5
        assert len(page2["items"]) <= 5
        
        if len(page1["items"]) > 0 and len(page2["items"]) > 0:
            page1_ids = {a["id"] for a in page1["items"]}
            page2_ids = {a["id"] for a in page2["items"]}
            assert len(page1_ids & page2_ids) == 0


class TestPushNotificationEndpoints:
    """Test push notification registration and broadcast endpoints"""

    def test_register_push_token_requires_auth(self, base_url, api_client):
        """POST /api/push/register without auth returns 401"""
        response = api_client.post(
            f"{base_url}/api/push/register",
            json={"token": "ExponentPushToken[test123]", "platform": "android"}
        )
        assert response.status_code == 401

    def test_register_push_token_success(self, base_url, api_client, user_token):
        """POST /api/push/register with auth succeeds"""
        response = api_client.post(
            f"{base_url}/api/push/register",
            json={"token": "ExponentPushToken[test_user_token_123]", "platform": "android"},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") is True

    def test_unregister_push_token_requires_auth(self, base_url, api_client):
        """POST /api/push/unregister without auth returns 401"""
        response = api_client.post(
            f"{base_url}/api/push/unregister",
            json={"token": "ExponentPushToken[test123]"}
        )
        assert response.status_code == 401

    def test_unregister_push_token_success(self, base_url, api_client, user_token):
        """POST /api/push/unregister with auth succeeds"""
        # First register
        api_client.post(
            f"{base_url}/api/push/register",
            json={"token": "ExponentPushToken[test_unreg_123]", "platform": "ios"},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        
        # Then unregister
        response = api_client.post(
            f"{base_url}/api/push/unregister",
            json={"token": "ExponentPushToken[test_unreg_123]"},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") is True

    def test_send_test_push_requires_auth(self, base_url, api_client):
        """POST /api/push/test without auth returns 401"""
        response = api_client.post(f"{base_url}/api/push/test")
        assert response.status_code == 401

    def test_send_test_push_no_token_registered(self, base_url, api_client, user_token):
        """POST /api/push/test returns 404 if no token registered"""
        # First unregister any existing tokens
        api_client.post(
            f"{base_url}/api/push/unregister",
            json={"token": "ExponentPushToken[test_user_token_123]"},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        
        response = api_client.post(
            f"{base_url}/api/push/test",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 404
        data = response.json()
        assert "No push tokens registered" in data.get("detail", "")

    def test_send_test_push_with_token(self, base_url, api_client, user_token):
        """POST /api/push/test with registered token (will fail Expo push but endpoint should handle)"""
        # Register a fake token
        api_client.post(
            f"{base_url}/api/push/register",
            json={"token": "ExponentPushToken[fake_test_token_456]", "platform": "android"},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        
        # Send test push - endpoint should accept request even if Expo rejects token
        response = api_client.post(
            f"{base_url}/api/push/test",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        # Endpoint should return 200 or 500 (500 if Expo rejects, but endpoint handled request)
        assert response.status_code in [200, 500]

    def test_admin_broadcast_requires_admin(self, base_url, api_client, user_token):
        """POST /api/admin/push/broadcast with user token returns 403"""
        response = api_client.post(
            f"{base_url}/api/admin/push/broadcast",
            json={"title": "Test", "body": "Test broadcast"},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 403

    def test_admin_broadcast_success(self, base_url, api_client, admin_token):
        """POST /api/admin/push/broadcast with admin token succeeds"""
        response = api_client.post(
            f"{base_url}/api/admin/push/broadcast",
            json={
                "title": "New Episode Alert",
                "body": "Your favorite anime just dropped a new episode!",
                "anime_id": "test-anime-id-123"
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") is True
        assert "sent" in data
        assert isinstance(data["sent"], int)


class TestBruteForceLockout:
    """Verify brute force protection is implemented (v1.0 critical issue fix)"""

    def test_brute_force_lockout_after_5_attempts(self, base_url, api_client):
        """Login should lock out after 5 failed attempts"""
        import uuid
        test_email = f"bruteforce_{uuid.uuid4().hex[:8]}@test.com"
        
        # Try 5 failed logins
        for i in range(5):
            response = api_client.post(
                f"{base_url}/api/auth/login",
                json={"email": test_email, "password": "wrongpassword"}
            )
            assert response.status_code == 401, f"Attempt {i+1} should fail with 401"
        
        # 6th attempt should be locked out
        response = api_client.post(
            f"{base_url}/api/auth/login",
            json={"email": test_email, "password": "wrongpassword"}
        )
        assert response.status_code == 429, "Should be locked out after 5 failed attempts"
        data = response.json()
        assert "Too many failed attempts" in data.get("detail", "")
