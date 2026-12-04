"""Limit metadata business groups and categories for a food user.

The category mapping file is the source of which category names belong to
Foods in each market. Retailers, channels, campaigns, and KPIs are left as
they are. A non-food user keeps the full lists, including food.
"""

import json
from functools import lru_cache
from pathlib import Path
from typing import Dict, FrozenSet, Iterable, List, Optional

FOOD_BUSINESS_GROUP = "Foods"
_MAPPING_PATH = Path(__file__).resolve().parents[1] / "data" / "coverage_mapping.json"


@lru_cache(maxsize=1)
def food_categories_by_market() -> Dict[str, FrozenSet[str]]:
    """Market name -> category names listed under Foods in the mapping file."""
    raw = json.loads(_MAPPING_PATH.read_text(encoding="utf-8"))
    markets = raw.get("markets") or {}
    scoped: Dict[str, FrozenSet[str]] = {}
    for market, body in markets.items():
        groups = (body or {}).get("businessGroups") or {}
        if FOOD_BUSINESS_GROUP not in groups:
            continue
        names = {
            str(name).strip()
            for name in groups.get(FOOD_BUSINESS_GROUP) or []
            if str(name).strip()
        }
        scoped[str(market)] = frozenset(names)
    return scoped


def _kept(values: Iterable, allowed: FrozenSet[str]) -> List:
    kept = []
    for item in values:
        text = item if isinstance(item, str) else item.value
        if str(text).strip() in allowed:
            kept.append(item)
    return kept


def apply_food_user_metadata(response: Dict, is_food_user: bool) -> Dict:
    """When is_food_user is true, keep only the Foods group and its categories.

    Markets that are not in the mapping file lose their category and business
    group options for a food user. Every other field on the market stays.
    """
    if not is_food_user:
        return response

    scope = food_categories_by_market()
    foods_only: FrozenSet[str] = frozenset({FOOD_BUSINESS_GROUP})
    for market, item in response.items():
        allowed: Optional[FrozenSet[str]] = scope.get(market)
        if allowed is None:
            item.category = []
            item.business_group = []
            continue
        item.category = _kept(item.category, allowed)
        item.business_group = _kept(item.business_group, foods_only)
    return response
