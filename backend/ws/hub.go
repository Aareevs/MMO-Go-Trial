package ws

import (
	"encoding/json"
	"mmo-lite/game"
	"time"
)

type Hub struct {
	clients    map[*Client]bool
	broadcast  chan []byte
	register   chan *Client
	unregister chan *Client
	gameState  *game.GameState
}

func NewHub(state *game.GameState) *Hub {
	return &Hub{
		broadcast:  make(chan []byte),
		register:   make(chan *Client),
		unregister: make(chan *Client),
		clients:    make(map[*Client]bool),
		gameState:  state,
	}
}

func (h *Hub) Run() {
	// State broadcast ticker (30 FPS)
	ticker := time.NewTicker(time.Second / 30)
	defer ticker.Stop()

	for {
		select {
		case client := <-h.register:
			h.clients[client] = true
			h.gameState.AddPlayer(client.id, client.username, client.color)
			
			// Notify others
			joinMsg, _ := json.Marshal(map[string]interface{}{
				"type": "player_joined",
				"id":   client.id,
			})
			h.broadcastMessage(joinMsg)

		case client := <-h.unregister:
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				close(client.send)
				h.gameState.RemovePlayer(client.id)
				
				leaveMsg, _ := json.Marshal(map[string]interface{}{
					"type": "player_left",
					"id":   client.id,
				})
				h.broadcastMessage(leaveMsg)
			}

		case message := <-h.broadcast:
			h.broadcastMessage(message)

		case <-ticker.C:
			// Broadcast state to all clients
			state := h.gameState.GetStateSnapshot()
			stateMsg, err := json.Marshal(map[string]interface{}{
				"type":    "state_update",
				"players": state,
			})
			if err == nil {
				h.broadcastMessage(stateMsg)
			}
		}
	}
}

func (h *Hub) broadcastMessage(message []byte) {
	for client := range h.clients {
		select {
		case client.send <- message:
		default:
			close(client.send)
			delete(h.clients, client)
		}
	}
}
