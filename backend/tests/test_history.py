"""Watch history endpoints testing - update history, continue watching"""
import pytest

class TestHistoryEndpoints:
    """Watch history tracking (requires auth)"""

    def test_update_history_without_auth(self, base_url, api_client):
        """POST /api/history without token should fail"""
        response = api_client.post(
            f"{base_url}/api/history",
            json={"anime_id": "test", "episode_id": "test", "progress": 0.5, "duration": 600}
        )
        assert response.status_code == 401

    def test_update_history_and_verify(self, base_url, api_client, user_token):
        """POST /api/history then verify in continue watching"""
        # Get anime with episodes
        trending_response = api_client.get(f"{base_url}/api/anime/trending")
        trending = trending_response.json()
        if len(trending) == 0:
            pytest.skip("No anime seeded")
        
        anime_id = trending[0]["id"]
        
        # Get full anime details to get episode
        anime_response = api_client.get(f"{base_url}/api/anime/{anime_id}")
        anime = anime_response.json()
        if len(anime.get("episodes", [])) == 0:
            pytest.skip("No episodes in anime")
        
        episode_id = anime["episodes"][0]["id"]
        
        # Update history
        update_response = api_client.post(
            f"{base_url}/api/history",
            json={
                "anime_id": anime_id,
                "episode_id": episode_id,
                "progress": 0.3,
                "duration": 600
            },
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert update_response.status_code == 200
        assert update_response.json().get("ok") is True
        
        # Verify in continue watching
        continue_response = api_client.get(
            f"{base_url}/api/history/continue",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert continue_response.status_code == 200
        continue_data = continue_response.json()
        assert isinstance(continue_data, list)
        
        # Check if our anime is in continue watching
        anime_ids = [item["anime"]["id"] for item in continue_data if "anime" in item]
        assert anime_id in anime_ids

    def test_continue_watching_excludes_completed(self, base_url, api_client, user_token):
        """Continue watching should exclude episodes with progress >= 0.95"""
        trending_response = api_client.get(f"{base_url}/api/anime/trending")
        trending = trending_response.json()
        if len(trending) == 0:
            pytest.skip("No anime seeded")
        
        anime_id = trending[0]["id"]
        anime_response = api_client.get(f"{base_url}/api/anime/{anime_id}")
        anime = anime_response.json()
        if len(anime.get("episodes", [])) == 0:
            pytest.skip("No episodes")
        
        episode_id = anime["episodes"][0]["id"]
        
        # Mark as completed (progress = 1.0)
        api_client.post(
            f"{base_url}/api/history",
            json={
                "anime_id": anime_id,
                "episode_id": episode_id,
                "progress": 1.0,
                "duration": 600
            },
            headers={"Authorization": f"Bearer {user_token}"}
        )
        
        # Check continue watching
        continue_response = api_client.get(
            f"{base_url}/api/history/continue",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        continue_data = continue_response.json()
        
        # This anime should NOT appear (progress >= 0.95)
        for item in continue_data:
            if item.get("anime", {}).get("id") == anime_id:
                assert item["progress"] < 0.95

    def test_continue_watching_without_auth(self, base_url, api_client):
        """GET /api/history/continue without token should fail"""
        response = api_client.get(f"{base_url}/api/history/continue")
        assert response.status_code == 401
