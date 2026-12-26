from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import get_settings
from app.database.base import Base
from app.modules.auth import models as _auth_models  # noqa: F401
from app.modules.discovery import models as _discovery_models  # noqa: F401
from app.modules.downloads import models as _downloads_models  # noqa: F401
from app.modules.library import models as _library_models  # noqa: F401
from app.modules.lyrics import models as _lyrics_models  # noqa: F401
from app.modules.podcasts import models as _podcasts_models  # noqa: F401
from app.modules.recommendations import models as _recommendations_models  # noqa: F401
from app.modules.search import models as _search_models  # noqa: F401
from app.modules.social import models as _social_models  # noqa: F401
from app.modules.streaming import models as _streaming_models  # noqa: F401
from app.modules.sync import models as _sync_models  # noqa: F401

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

settings = get_settings()
config.set_main_option("sqlalchemy.url", settings.database_url)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
