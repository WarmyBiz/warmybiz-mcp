# WarmyBiz MCP

Connect an MCP client to [WarmyBiz](https://warmybiz.com/) over local stdio. This dependency-free Node.js bridge forwards six read-only tools to the hosted WarmyBiz MCP endpoint. It can't launch campaigns, change settings or send messages.

## Setup

1. Install Node.js 22 or newer. Clone this repository and run `node --test bridge.test.mjs`. These tests run offline with synthetic responses.
2. In WarmyBiz, open **Settings → API & MCP**. Copy the MCP address and obtain an API key for the intended workspace. You need an account with API access.
3. Set `WARMYBIZ_MCP_URL` to the copied address and `WARMYBIZ_API_KEY` to the key in the environment passed to the bridge. Use a secret manager or your client's protected environment settings. Keep the key out of your repository, prompts and screenshots.
4. Configure a local stdio server in your client. Replace the example path with an absolute path to the cloned file. For clients using this JSON format, add the following entry.

```json
{
  "mcpServers": {
    "warmybiz": {
      "command": "node",
      "args": ["/absolute/path/to/warmybiz-mcp/bridge.mjs"]
    }
  }
}
```

5. Restart the client and inspect its tool list. Try “List the campaigns in my WarmyBiz workspace with their pause status and reply counts.”

## Available reads

| Question | Tools |
| --- | --- |
| Which existing prospects have useful website evidence? | `search_businesses`, `get_business` |
| Where is a campaign waiting? | `list_campaigns`, `campaign_progress`, `list_approvals` |
| Which recent replies need attention? | `list_replies` |

Pair these tools with [WarmyBiz Skills](https://github.com/WarmyBiz/warmybiz-skills).

## Connection and privacy

The bridge supports the stateless JSON responses of WarmyBiz over HTTPS at the path `/api/mcp` on `warmybiz.com` or `app.warmybiz.com`. It rejects redirects. It filters tool discovery and checks every call against the same allowlist. The underlying workspace key may have wider permissions. Use this bridge only with trusted clients and models allowed to process your workspace data. Tool results can include contact details and private replies.

If a client cannot connect, verify that it passes both environment variables to the child process. For HTTP 401, check the workspace key. For an unavailable tool, check workspace access and refresh discovery. Never post raw results or credentials in issues.
