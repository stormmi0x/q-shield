from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    app_name: str = "PostQScan API"
    app_version: str = "0.1.0"
    app_env: str = "development"
    bitcoin_api_urls: str = "https://mempool.space/api,https://blockstream.info/api"
    ethereum_rpc_urls: str = "https://ethereum-rpc.publicnode.com,https://eth.llamarpc.com"
    cors_origins: str = "http://localhost:3002,http://127.0.0.1:3002"
    cors_origin_regex: str = r"^https://[a-zA-Z0-9-]+\.vercel\.app$"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def btc_url_list(self) -> list[str]:
        return [u.strip().rstrip("/") for u in self.bitcoin_api_urls.split(",") if u.strip()]

    @property
    def eth_url_list(self) -> list[str]:
        return [u.strip() for u in self.ethereum_rpc_urls.split(",") if u.strip()]


settings = Settings()
