import { handleSuggest } from '../../lib/suggest'

export const POST = (request: Request) => handleSuggest(request)
