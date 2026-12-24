import React from 'react';
import {createRoot} from 'react-dom/client';
import '../app/globals.css';
class Boundary extends React.Component {
 state={error:null};
 static getDerivedStateFromError(error){return {error};}
 render(){return this.state.error?<main className="app-loading"><section><h2>Dit onderdeel kon niet laden</h2><p>{this.state.error.message}</p><a href="/">Terug naar de studio</a></section></main>:this.props.children}
}
export const mount=App=>createRoot(document.getElementById('root')).render(<Boundary><App/></Boundary>);
