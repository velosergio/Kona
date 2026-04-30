import React from "react"
import ReactDOM from "react-dom/client"
import { App } from "./App"
import "./index.css"

const startApp = () => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}

if (typeof window !== "undefined" && window.cordova) {
  document.addEventListener("deviceready", startApp, false)
} else {
  startApp()
}
