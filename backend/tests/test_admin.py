"""Admin endpoints testing - stats, anime CRUD (requires admin role)"""
import pytest

class TestAdminEndpoints:
    """Admin-only endpoints with role enforcement"""

    def test_admin_stats_without_auth(self, base_url, api_client):
        """GET /api/admin/stats without token should fail"""
        response = api_client.get(f"{base_url}/api/admin/stats")
        assert response.status_code == 401

    def test_admin_stats_with_user_token(self, base_url, api_client, user_token):
        """GET /api/admin/stats with non-admin token should return 403"""
        response = api_client.get(
            f"{base_url}/api/admin/stats",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 403

    def test_admin_stats_with_admin_token(self, base_url, api_client, admin_token):
        """GET /api/admin/stats with admin token returns stats"""
        response = api_client.get(
            f"{base_url}/api/admin/stats",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "users" in data
        assert "anime" in data
        assert "favorites" in data
        assert "history_entries" in data
        assert isinstance(data["users"], int)
        assert isinstance(data["anime"], int)

    def test_admin_list_anime(self, base_url, api_client, admin_token):
        """GET /api/admin/anime returns all anime"""
        response = api_client.get(
            f"{base_url}/api/admin/anime",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        assert len(data) > 0

    def test_admin_list_anime_non_admin(self, base_url, api_client, user_token):
        """GET /api/admin/anime with user token should return 403"""
        response = api_client.get(
            f"{base_url}/api/admin/anime",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 403

    def test_admin_create_anime_and_verify(self, base_url, api_client, admin_token):
        """POST /api/admin/anime creates anime then verify via GET"""
        import uuid
        test_title = f"TEST_Anime_{uuid.uuid4().hex[:8]}"
        
        create_payload = {
            "title": test_title,
            "description": "Test anime description",
            "banner": "https://example.com/banner.jpg",
            "poster": "https://example.com/poster.jpg",
            "categories": ["Action", "Adventure"],
            "rating": 8.5,
            "year": 2024,
            "status": "ongoing",
            "trending": False,
            "popular": False,
            "latest": True,
            "episodes": [
                {
                    "number": 1,
                    "title": "Episode 1",
                    "duration": 1440,
                    "video_url": "https://example.com/ep1.mp4"
                }
            ]
        }
        
        create_response = api_client.post(
            f"{base_url}/api/admin/anime",
            json=create_payload,
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert create_response.status_code == 200
        created = create_response.json()
        assert "id" in created
        assert created["title"] == test_title
        anime_id = created["id"]
        
        # Verify via public GET endpoint
        get_response = api_client.get(f"{base_url}/api/anime/{anime_id}")
        assert get_response.status_code == 200
        fetched = get_response.json()
        assert fetched["title"] == test_title
        assert fetched["id"] == anime_id

    def test_admin_create_anime_non_admin(self, base_url, api_client, user_token):
        """POST /api/admin/anime with user token should return 403"""
        response = api_client.post(
            f"{base_url}/api/admin/anime",
            json={
                "title": "Test",
                "description": "Test",
                "banner": "https://example.com/banner.jpg",
                "poster": "https://example.com/poster.jpg",
                "categories": ["Action"],
                "rating": 8.0,
                "year": 2024,
                "status": "ongoing",
                "episodes": []
            },
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 403

    def test_admin_delete_anime_and_verify(self, base_url, api_client, admin_token):
        """DELETE /api/admin/anime/{id} then verify 404 on GET"""
        import uuid
        test_title = f"TEST_ToDelete_{uuid.uuid4().hex[:8]}"
        
        # Create anime first
        create_response = api_client.post(
            f"{base_url}/api/admin/anime",
            json={
                "title": test_title,
                "description": "To be deleted",
                "banner": "https://example.com/banner.jpg",
                "poster": "https://example.com/poster.jpg",
                "categories": ["Action"],
                "rating": 7.0,
                "year": 2024,
                "status": "ongoing",
                "episodes": []
            },
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        anime_id = create_response.json()["id"]
        
        # Delete it
        delete_response = api_client.delete(
            f"{base_url}/api/admin/anime/{anime_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert delete_response.status_code == 200
        assert delete_response.json().get("ok") is True
        
        # Verify it's gone
        get_response = api_client.get(f"{base_url}/api/anime/{anime_id}")
        assert get_response.status_code == 404

    def test_admin_delete_anime_non_admin(self, base_url, api_client, user_token):
        """DELETE /api/admin/anime/{id} with user token should return 403"""
        response = api_client.delete(
            f"{base_url}/api/admin/anime/some-id",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 403

    def test_admin_delete_nonexistent_anime(self, base_url, api_client, admin_token):
        """DELETE non-existent anime should return 404"""
        response = api_client.delete(
            f"{base_url}/api/admin/anime/nonexistent-id-12345",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 404
