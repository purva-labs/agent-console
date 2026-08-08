from datetime import datetime
from zoneinfo import ZoneInfo

from bson.codec_options import CodecOptions


UTC_TIMEZONE_NAME = "UTC"
UTC = ZoneInfo(UTC_TIMEZONE_NAME)
# Backwards-compatible names for stored documents and existing imports.
IST = UTC
IST_CODEC_OPTIONS = CodecOptions(tz_aware=True, tzinfo=UTC)


def now_ist() -> datetime:
    return datetime.now(tz=UTC)


def as_ist(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)
