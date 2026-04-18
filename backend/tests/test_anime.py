"""Anime endpoints testing - trending, popular, latest, categories, search, details"""
import pytest

class TestAnimeEndpoints:
    """Public anime endpoints (no auth required)"""

    def test_get_trending(self, base_url, api_client):
        """GET /api/anime/trending returns list"""
        response = api_client.get(f"{base_url}/api/anime/trending")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        if len(data) > 0:
            anime = data[0]
            assert "id" in anime
            assert "title" in anime
            assert anime.get("trending") is True
            assert "_id" not in anime

    def test_get_popular(self, base_url, api_client):
        """GET /api/anime/popular returns list"""
        response = api_client.get(f"{base_url}/api/anime/popular")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        if len(data) > 0:
            anime = data[0]
            assert "id" in anime
            assert "title" in anime
            assert anime.get("popular") is True

    def test_get_latest(self, base_url, api_client):
        """GET /api/anime/latest returns list"""
        response = api_client.get(f"{base_url}/api/anime/latest")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        if len(data) > 0:
            anime = data[0]
            assert "id" in anime
            assert anime.get("latest") is True

    def test_get_categories(self, base_url, api_client):
        """GET /api/anime/categories returns category list"""
        response = api_client.get(f"{base_url}/api/anime/categories")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        assert "Action" in data
        assert "Romance" in data

    def test_get_by_category(self, base_url, api_client):
        """GET /api/anime/category/{name} returns filtered list with pagination (v2.0)"""
        response = api_client.get(f"{base_url}/api/anime/category/Action")
        assert response.status_code == 200
        data = response.json()
        # v2.0: Returns {items, total, skip, limit}
        assert isinstance(data, dict)
        assert "items" in data
        assert "total" in data
        items = data["items"]
        if len(items) > 0:
            anime = items[0]
            assert "Action" in anime.get("categories", [])

    def test_search_anime(self, base_url, api_client):
        """GET /api/anime/search?q=term returns matching results"""
        response = api_client.get(f"{base_url}/api/anime/search?q=shadow")
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)

    def test_search_empty_query(self, base_url, api_client):
        """Search with empty query returns empty list"""
        response = api_client.get(f"{base_url}/api/anime/search?q=")
        assert response.status_code == 200
        data = response.json()
        assert data == []

    def test_get_anime_by_id(self, base_url, api_client):
        """GET /api/anime/{id} returns anime details with episodes"""
        # First get a trending anime to get valid ID
        trending_response = api_client.get(f"{base_url}/api/anime/trending")
        assert trending_response.status_code == 200
        trending = trending_response.json()
        if len(trending) == 0:
            pytest.skip("No anime seeded")
        
        anime_id = trending[0]["id"]
        response = api_client.get(f"{base_url}/api/anime/{anime_id}")
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == anime_id
        assert "title" in data
        assert "description" in data
        assert "episodes" in data
        assert isinstance(data["episodes"], list)
        if len(data["episodes"]) > 0:
            ep = data["episodes"][0]
            assert "id" in ep
            assert "number" in ep
            assert "video_url" in ep

    def test_get_anime_invalid_id(self, base_url, api_client):
        """GET /api/anime/{invalid_id} returns 404"""
        response = api_client.get(f"{base_url}/api/anime/nonexistent-id-12345")
        assert response.status_code == 404
