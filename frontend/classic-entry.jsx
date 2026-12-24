// The previous multi-brand control room is a separate build entry. It shares
// the engine and services with the current studio, and has no route in Next.
import React from 'react'
import {createRoot} from 'react-dom/client'
import ClassicStudio from './ClassicStudio.jsx'
createRoot(document.getElementById('root')).render(<ClassicStudio/>)
