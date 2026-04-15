package main

import (
	"log"
	"mmo-lite/game"
	"mmo-lite/ws"
	"net/http"
)

func main() {
	// Temporary sessions, no DB needed
	// dsn := os.Getenv("DATABASE_URL")
	// if dsn == "" {
	// 	dsn = "postgres://user:password@localhost:5432/mmo?sslmode=disable"
	// }
	// db.InitDB(dsn)

	// Initialize Game State
	gameState := game.NewGameState()
	go gameState.RunLoop()

	// Initialize WebSocket Hubs
	slitherHub := ws.NewHub(gameState)
	go slitherHub.Run()
	
	raceState := game.NewRaceState()
	go raceState.RunLoop()
	raceHub := ws.NewRaceHub(raceState)
	go raceHub.Run()

	http.HandleFunc("/ws/slither", func(w http.ResponseWriter, r *http.Request) {
		ws.ServeWs(slitherHub, w, r)
	})

	http.HandleFunc("/ws/race", func(w http.ResponseWriter, r *http.Request) {
		ws.ServeRaceWs(raceHub, w, r)
	})

	log.Println("Server starting on :8080")
	err := http.ListenAndServe(":8080", nil)
	if err != nil {
		log.Fatal("ListenAndServe: ", err)
	}
}
