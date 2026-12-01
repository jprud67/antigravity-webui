from unittest.mock import AsyncMock, patch

import pytest

from app.services import agy_driver


def test_parse_model_metadata_xhigh():
    meta = agy_driver.parse_model_metadata("gemini-4-hydrogen-xhigh", "Gemini 4 Hydrogen (XHigh)")
    assert meta["family_id"] == "gemini-4-hydrogen"
    assert meta["family_name"] == "Gemini 4 Hydrogen"
    assert meta["effort"] == "xhigh"
    assert "xhigh" in meta["supported_efforts"]


@pytest.mark.asyncio
async def test_get_model_families_groups_hydrogen_xhigh():
    raw_models = [
        agy_driver.parse_model_metadata("gemini-4-hydrogen-high", "Gemini 4 Hydrogen (High)"),
        agy_driver.parse_model_metadata("gemini-4-hydrogen-xhigh", "Gemini 4 Hydrogen (XHigh)"),
        agy_driver.parse_model_metadata("gemini-4-hydrogen-medium", "Gemini 4 Hydrogen (Medium)"),
        agy_driver.parse_model_metadata("gemini-4-hydrogen-low", "Gemini 4 Hydrogen (Low)"),
    ]
    old_cache = dict(agy_driver._models_cache)
    try:
        agy_driver._models_cache = {"data": None, "timestamp": 0.0}
        with patch("app.services.agy_driver.get_available_models", new=AsyncMock(return_value=raw_models)):
            families = await agy_driver.get_model_families()
        assert len(families) == 1
        fam = families[0]
        assert fam["id"] == "gemini-4-hydrogen"
        assert fam["name"] == "Gemini 4 Hydrogen"
        assert fam["default_effort"] == "low"
        assert fam["supported_efforts"] == ["xhigh", "high", "medium", "low"]
        assert fam["variants"] == {
            "high": "gemini-4-hydrogen-high",
            "xhigh": "gemini-4-hydrogen-xhigh",
            "medium": "gemini-4-hydrogen-medium",
            "low": "gemini-4-hydrogen-low",
        }
    finally:
        agy_driver._models_cache = old_cache


def test_resolve_model_and_effort_hydrogen_and_legacy_fallback():
    hydrogen_only = [
        {
            "id": "gemini-4-hydrogen",
            "name": "Gemini 4 Hydrogen",
            "default_effort": "low",
            "supported_efforts": ["xhigh", "high", "medium", "low"],
            "variants": {
                "xhigh": "gemini-4-hydrogen-xhigh",
                "high": "gemini-4-hydrogen-high",
                "medium": "gemini-4-hydrogen-medium",
                "low": "gemini-4-hydrogen-low",
            },
        }
    ]

    assert agy_driver.resolve_model_and_effort("Gemini 4 Hydrogen", "medium", families=hydrogen_only) == (
        "gemini-4-hydrogen-medium",
        None,
    )
    assert agy_driver.resolve_model_and_effort("Gemini 4 Hydrogen", "xhigh", families=hydrogen_only) == (
        "gemini-4-hydrogen-xhigh",
        None,
    )
    assert agy_driver.resolve_model_and_effort("Gemini 4 Hydrogen (XHigh)", None, families=hydrogen_only) == (
        "gemini-4-hydrogen-xhigh",
        None,
    )
    assert agy_driver.resolve_model_and_effort("gemini-4-hydrogen-xhigh", "low", families=hydrogen_only) == (
        "gemini-4-hydrogen-low",
        None,
    )
    # Stale gemini-3.8-flash-medium falls back cleanly to live gemini-4-hydrogen-medium
    assert agy_driver.resolve_model_and_effort("gemini-3.8-flash-medium", None, families=hydrogen_only) == (
        "gemini-4-hydrogen-medium",
        None,
    )
    assert agy_driver.resolve_model_and_effort("Gemini 3.8 Flash (Low)", None, families=hydrogen_only) == (
        "gemini-4-hydrogen-low",
        None,
    )
    # Custom model in settings is preserved
    assert agy_driver.resolve_model_and_effort("my-custom-model", "medium", families=hydrogen_only) == (
        "my-custom-model",
        "medium",
    )

    # Legacy CLI environments that still provide gemini-3.8-flash keep working
    legacy_families = [
        {
            "id": "gemini-3.8-flash",
            "name": "Gemini 3.8 Flash",
            "default_effort": "low",
            "supported_efforts": ["high", "medium", "low"],
            "variants": {
                "high": "gemini-3.8-flash-high",
                "medium": "gemini-3.8-flash-medium",
                "low": "gemini-3.8-flash-low",
            },
        }
    ]
    assert agy_driver.resolve_model_and_effort("gemini-3.8-flash-medium", None, families=legacy_families) == (
        "gemini-3.8-flash-medium",
        None,
    )
