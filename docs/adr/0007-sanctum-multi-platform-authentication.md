# Sanctum Multi-Platform Authentication

We will use Laravel Sanctum personal access tokens for cross-platform authentication across Web, Desktop, and Mobile clients. Tokens are persisted in native platform vaults (macOS Keychain and Windows Credential Manager via Tauri, Expo SecureStore on iOS/Android, and HttpOnly cookies on Web browsers), ensuring continuous offline authorization and seamless token refresh when network connectivity is available.
