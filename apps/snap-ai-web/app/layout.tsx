import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'Snap AI | Intelligence workspace',description:'Local-first vision, conversation and discovery workspace'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
