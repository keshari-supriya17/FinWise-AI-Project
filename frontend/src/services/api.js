export const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
export async function getSavedState(){
  const response = await fetch(`${API_URL}/api/state`)
  if(!response.ok) throw new Error(`Could not load saved data (${response.status})`)
  return response.json()
}
export async function saveSection(key,value){
  const response = await fetch(`${API_URL}/api/state/${key}`,{
    method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)
  })
  if(!response.ok) throw new Error(`Could not save ${key} (${response.status})`)
  return response.json()
}
