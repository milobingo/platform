import './sandbox.js';
import {mount} from './mount.jsx';
import Family from '../frontend/FamilyApp.jsx';
import '../prototype.css';
import CoupledFamily from '../frontend/CoupledFamily.jsx';
mount(new URLSearchParams(location.search).get('koppel')==='1'?CoupledFamily:Family);
import '../frontend/family-new.css';
