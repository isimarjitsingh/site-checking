"""Upload storage: local disk by default, S3-compatible object storage when S3_BUCKET is set.

Records only ever store the file *name* (e.g. ``<uuid>.jpg``); how it is stored/served is an
implementation detail here. boto3 is imported lazily so local-only installs don't need it.
"""

from pathlib import Path

from .config import S3_BUCKET, S3_ENDPOINT_URL, S3_PRESIGN_SECONDS, S3_REGION, UPLOAD_DIR


def _client():
    import boto3  # lazy: only required when S3_BUCKET is configured

    return boto3.client(
        "s3",
        region_name=S3_REGION,
        endpoint_url=S3_ENDPOINT_URL,
    )


def using_s3() -> bool:
    return bool(S3_BUCKET)


def save_file(name: str, data: bytes, content_type: str) -> None:
    if using_s3():
        _client().put_object(Bucket=S3_BUCKET, Key=name, Body=data, ContentType=content_type)
        return
    (UPLOAD_DIR / name).write_bytes(data)


def local_path(name: str) -> Path | None:
    """Local file path for `name`, or None if missing / S3 is in use."""
    if using_s3():
        return None
    path = (UPLOAD_DIR / name).resolve()
    if path.parent != UPLOAD_DIR.resolve() or not path.is_file():
        return None
    return path


def presigned_url(name: str) -> str | None:
    """Short-lived signed GET URL for S3 objects (the media endpoint redirects here)."""
    if not using_s3():
        return None
    return _client().generate_presigned_url(
        "get_object",
        Params={"Bucket": S3_BUCKET, "Key": name},
        ExpiresIn=S3_PRESIGN_SECONDS,
    )
