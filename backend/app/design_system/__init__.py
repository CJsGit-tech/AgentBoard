"""Design system feature: screens built from shared, versioned components.

Layout (hexagonal):
- domain.py   rules, no storage or transport
- ports.py    the storage port the service depends on
- service.py  use cases shared by HTTP and MCP
- postgres.py storage adapter
- http.py     HTTP adapter
"""
from .postgres import PostgresDesignStore
from .service import DesignService

designs = DesignService(PostgresDesignStore())
