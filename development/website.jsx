import './sandbox.js';
import {mount} from './mount.jsx';
import {readOrderDemo} from '../frontend/order-demo-store.js';
import Website from '../components/Website.jsx';

mount(() => <Website rehearsal show={readOrderDemo().shows.find(show=>show.brandId==='vlampie')}/>);
