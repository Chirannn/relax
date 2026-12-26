from collections import defaultdict

from fastapi import WebSocket, WebSocketDisconnect


class ConnectConnectionManager:
    def __init__(self) -> None:
        self._users: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._users[user_id].add(websocket)

    def disconnect(self, user_id: str, websocket: WebSocket) -> None:
        conns = self._users.get(user_id)
        if not conns:
            return
        conns.discard(websocket)
        if not conns:
            self._users.pop(user_id, None)

    async def broadcast_user(self, user_id: str, payload: dict[str, object]) -> None:
        conns = list(self._users.get(user_id, ()))
        for ws in conns:
            try:
                await ws.send_json(payload)
            except (WebSocketDisconnect, RuntimeError):
                self.disconnect(user_id, ws)


connect_ws_manager = ConnectConnectionManager()
