"""
Backend tests for AnimeX Pro v1.2 - HLS video and subtitle support
Tests:
- Episode schema with subtitle_url field
- POST /api/admin/anime with HLS (.m3u8) video URLs
- POST /api/admin/anime with VTT (.vtt) subtitle URLs
- GET /api/anime/{id} returns episodes with subtitle_url
- DELETE /api/admin/anime/{id} cleanup
"""
import pytest
import requests

# Sample URLs for testing
HLS_VIDEO_URL = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
MP4_VIDEO_URL = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
VTT_SUBTITLE_URL = "https://raw.githubusercontent.com/brenopolanski/html5-video-webvtt-example/master/MIB2-subtitles-pt-BR.vtt"


class TestHLSSubtitles:
    """Test v1.2 HLS video and subtitle features"""

    def test_create_anime_with_hls_and_subtitles(self, base_url, admin_token):
        """Create anime with HLS video URL and VTT subtitle URL"""
        payload = {
            "title": "TEST_HLS_Anime_With_Subtitles",
            "description": "Test anime with HLS streaming and VTT subtitles",
            "banner": "https://images.unsplash.com/photo-1766285511125-cc64f94347d0?w=1200",
            "poster": "https://images.unsplash.com/photo-1746960854615-d99ee8e55b96?w=600",
            "categories": ["Action"],
            "rating": 8.5,
            "year": 2024,
            "status": "ongoing",
            "trending": True,
            "popular": True,
            "latest": True,
            "episodes": [
                {
                    "number": 1,
                    "title": "Episode 1 - HLS with Subtitles",
                    "duration": 1200,
                    "video_url": HLS_VIDEO_URL,
                    "subtitle_url": VTT_SUBTITLE_URL
                },
                {
                    "number": 2,
                    "title": "Episode 2 - MP4 without Subtitles",
                    "duration": 1200,
                    "video_url": MP4_VIDEO_URL,
                    "subtitle_url": None
                }
            ]
        }
        
        response = requests.post(
            f"{base_url}/api/admin/anime",
            json=payload,
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200, f"Failed to create anime: {response.text}"
        data = response.json()
        
        # Verify response structure
        assert "id" in data
        assert data["title"] == payload["title"]
        assert len(data["episodes"]) == 2
        
        # Verify episode 1 has HLS and subtitle
        ep1 = data["episodes"][0]
        assert ep1["video_url"] == HLS_VIDEO_URL
        assert ep1["subtitle_url"] == VTT_SUBTITLE_URL
        assert ".m3u8" in ep1["video_url"]
        
        # Verify episode 2 has MP4 and no subtitle
        ep2 = data["episodes"][1]
        assert ep2["video_url"] == MP4_VIDEO_URL
        assert ep2["subtitle_url"] is None
        
        # Store anime_id for cleanup
        pytest.hls_anime_id = data["id"]
        print(f"✓ Created anime with HLS+VTT: {data['id']}")

    def test_get_anime_returns_subtitle_url(self, base_url, admin_token):
        """GET /api/anime/{id} returns episodes with subtitle_url field"""
        # Use the anime created in previous test
        anime_id = getattr(pytest, 'hls_anime_id', None)
        if not anime_id:
            pytest.skip("No HLS anime created in previous test")
        
        response = requests.get(f"{base_url}/api/anime/{anime_id}")
        assert response.status_code == 200, f"Failed to get anime: {response.text}"
        
        data = response.json()
        assert len(data["episodes"]) == 2
        
        # Verify episode 1 has subtitle_url
        ep1 = data["episodes"][0]
        assert "subtitle_url" in ep1
        assert ep1["subtitle_url"] == VTT_SUBTITLE_URL
        assert ep1["video_url"] == HLS_VIDEO_URL
        
        # Verify episode 2 has subtitle_url field (null)
        ep2 = data["episodes"][1]
        assert "subtitle_url" in ep2
        assert ep2["subtitle_url"] is None
        
        print(f"✓ GET /api/anime/{anime_id} returns subtitle_url correctly")

    def test_create_anime_with_multiple_hls_episodes(self, base_url, admin_token):
        """Create anime with multiple HLS episodes, some with subtitles"""
        payload = {
            "title": "TEST_Multi_HLS_Episodes",
            "description": "Test anime with multiple HLS episodes",
            "banner": "https://images.unsplash.com/photo-1766285511125-cc64f94347d0?w=1200",
            "poster": "https://images.unsplash.com/photo-1746960854615-d99ee8e55b96?w=600",
            "categories": ["Sci-Fi"],
            "rating": 9.0,
            "year": 2024,
            "status": "ongoing",
            "trending": False,
            "popular": True,
            "latest": True,
            "episodes": [
                {
                    "number": 1,
                    "title": "Episode 1",
                    "duration": 1400,
                    "video_url": HLS_VIDEO_URL,
                    "subtitle_url": VTT_SUBTITLE_URL
                },
                {
                    "number": 2,
                    "title": "Episode 2",
                    "duration": 1400,
                    "video_url": HLS_VIDEO_URL,
                    "subtitle_url": VTT_SUBTITLE_URL
                },
                {
                    "number": 3,
                    "title": "Episode 3",
                    "duration": 1400,
                    "video_url": HLS_VIDEO_URL,
                    "subtitle_url": None
                }
            ]
        }
        
        response = requests.post(
            f"{base_url}/api/admin/anime",
            json=payload,
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200, f"Failed to create anime: {response.text}"
        data = response.json()
        
        assert len(data["episodes"]) == 3
        assert all(ep["video_url"] == HLS_VIDEO_URL for ep in data["episodes"])
        assert data["episodes"][0]["subtitle_url"] == VTT_SUBTITLE_URL
        assert data["episodes"][1]["subtitle_url"] == VTT_SUBTITLE_URL
        assert data["episodes"][2]["subtitle_url"] is None
        
        pytest.multi_hls_anime_id = data["id"]
        print(f"✓ Created anime with 3 HLS episodes: {data['id']}")

    def test_delete_hls_anime(self, base_url, admin_token):
        """DELETE /api/admin/anime/{id} works for HLS anime"""
        anime_id = getattr(pytest, 'hls_anime_id', None)
        if not anime_id:
            pytest.skip("No HLS anime to delete")
        
        response = requests.delete(
            f"{base_url}/api/admin/anime/{anime_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200, f"Failed to delete anime: {response.text}"
        
        # Verify anime is deleted
        get_response = requests.get(f"{base_url}/api/anime/{anime_id}")
        assert get_response.status_code == 404
        
        print(f"✓ Deleted HLS anime: {anime_id}")

    def test_verify_v12_anime_has_subtitle_url_field(self, base_url):
        """Verify v1.2 anime have subtitle_url field"""
        # Note: Seeded anime from v1.0/v1.1 won't have subtitle_url field
        # This test verifies that NEW anime created in v1.2 have the field
        # We'll use the anime created in previous tests
        anime_id = getattr(pytest, 'multi_hls_anime_id', None)
        if not anime_id:
            pytest.skip("No v1.2 anime to test")
        
        detail_response = requests.get(f"{base_url}/api/anime/{anime_id}")
        assert detail_response.status_code == 200, f"Failed to get anime: {detail_response.text}"
        
        anime = detail_response.json()
        if len(anime["episodes"]) > 0:
            # All episodes should have subtitle_url field (even if None)
            for ep in anime["episodes"]:
                assert "subtitle_url" in ep, f"Episode {ep['number']} missing subtitle_url field"
        
        print(f"✓ v1.2 anime have subtitle_url field")

    def test_z_cleanup_multi_hls_anime(self, base_url, admin_token):
        """Final cleanup: Delete multi-episode HLS anime"""
        anime_id = getattr(pytest, 'multi_hls_anime_id', None)
        if not anime_id:
            pytest.skip("No multi-HLS anime to delete")
        
        response = requests.delete(
            f"{base_url}/api/admin/anime/{anime_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        print(f"✓ Deleted multi-HLS anime: {anime_id}")
