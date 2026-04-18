"""Favorites endpoints testing - list, add, remove, check (all require auth)"""
import pytest

class TestFavoritesEndpoints:
    """Favorites CRUD with authentication"""

    def test_list_favorites_without_auth(self, base_url, api_client):
        """GET /api/favorites without token should fail"""
        response = api_client.get(f"{base_url}/api/favorites")
        assert response.status_code == 401

    def test_list_favorites_with_auth(self, base_url, api_client, user_token):
        """GET /api/favorites with valid token"""
        response = api_client.get(
            f"{base_url}/api/favorites",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)

    def test_add_favorite_and_verify(self, base_url, api_client, user_token):
        """POST /api/favorites then verify it appears in list"""
        # Get a valid anime ID
        trending_response = api_client.get(f"{base_url}/api/anime/trending")
        assert trending_response.status_code == 200
        trending = trending_response.json()
        if len(trending) == 0:
            pytest.skip("No anime seeded")
        
        anime_id = trending[0]["id"]
        
        # Add to favorites
        add_response = api_client.post(
            f"{base_url}/api/favorites",
            json={"anime_id": anime_id},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert add_response.status_code == 200
        add_data = add_response.json()
        assert add_data.get("ok") is True
        
        # Verify it appears in list
        list_response = api_client.get(
            f"{base_url}/api/favorites",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert list_response.status_code == 200
        favorites = list_response.json()
        anime_ids = [a["id"] for a in favorites]
        assert anime_id in anime_ids

    def test_add_favorite_duplicate(self, base_url, api_client, user_token):
        """Adding same favorite twice should not error"""
        trending_response = api_client.get(f"{base_url}/api/anime/trending")
        trending = trending_response.json()
        if len(trending) == 0:
            pytest.skip("No anime seeded")
        
        anime_id = trending[0]["id"]
        
        # Add twice
        api_client.post(
            f"{base_url}/api/favorites",
            json={"anime_id": anime_id},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        response = api_client.post(
            f"{base_url}/api/favorites",
            json={"anime_id": anime_id},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data.get("already") is True

    def test_check_favorite(self, base_url, api_client, user_token):
        """GET /api/favorites/check/{id} returns favorited status"""
        trending_response = api_client.get(f"{base_url}/api/anime/trending")
        trending = trending_response.json()
        if len(trending) == 0:
            pytest.skip("No anime seeded")
        
        anime_id = trending[0]["id"]
        
        # Add to favorites
        api_client.post(
            f"{base_url}/api/favorites",
            json={"anime_id": anime_id},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        
        # Check status
        response = api_client.get(
            f"{base_url}/api/favorites/check/{anime_id}",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "favorited" in data
        assert data["favorited"] is True

    def test_remove_favorite_and_verify(self, base_url, api_client, user_token):
        """DELETE /api/favorites/{id} then verify removal"""
        trending_response = api_client.get(f"{base_url}/api/anime/trending")
        trending = trending_response.json()
        if len(trending) == 0:
            pytest.skip("No anime seeded")
        
        anime_id = trending[0]["id"]
        
        # Add first
        api_client.post(
            f"{base_url}/api/favorites",
            json={"anime_id": anime_id},
            headers={"Authorization": f"Bearer {user_token}"}
        )
        
        # Remove
        delete_response = api_client.delete(
            f"{base_url}/api/favorites/{anime_id}",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert delete_response.status_code == 200
        
        # Verify removed
        check_response = api_client.get(
            f"{base_url}/api/favorites/check/{anime_id}",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert check_response.status_code == 200
        assert check_response.json()["favorited"] is False
