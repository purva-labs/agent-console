from app.services.operator_access_service import OperatorAccessService
from app.utils.config import Settings


def _service(workspace_host: str, **overrides: object) -> OperatorAccessService:
    values: dict[str, object] = {
        "MONGO_URI": "mongodb://localhost:27017",
        "MONGO_DB_NAME": "agent-console-test",
        "CODEX_WORKSPACE_HOST": workspace_host,
        "CODEX_WORKSPACE_CONTAINER": "/workspace",
        "CODEX_IMAGE_NAME": "codex:test",
    }
    values.update(overrides)
    return OperatorAccessService(Settings(**values, _env_file=None))


def test_workspace_host_path_maps_to_dedicated_container_mount(tmp_path) -> None:
    workspace = tmp_path / "agent-console-workspace"
    workspace.mkdir()
    service = _service(str(workspace))

    assert service.normalize_cwd(None) == str(workspace)
    assert service.to_container_path(str(workspace)) == "/workspace"
    assert service.build_mounts(primary_path=str(workspace)) == {}


def test_workspace_descendant_maps_below_container_workspace(tmp_path) -> None:
    workspace = tmp_path / "agent-console-workspace"
    project = workspace / "projects" / "sample"
    project.mkdir(parents=True)
    service = _service(str(workspace))

    assert service.to_container_path(str(project)) == "/workspace/projects/sample"


def test_external_allowed_path_keeps_host_mount_mapping(tmp_path) -> None:
    workspace = tmp_path / "agent-console-workspace"
    project = tmp_path / "project"
    workspace.mkdir()
    project.mkdir()
    service = _service(str(workspace), OPERATOR_ALLOWED_PATHS=str(project))

    assert service.to_container_path(str(project)) == f"/host{project}"
    assert service.build_mounts(primary_path=str(project)) == {
        str(project): {"bind": f"/host{project}", "mode": "rw"}
    }
