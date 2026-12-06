import {auth} from "@/auth";
 


export async function GET() {
    const session = await auth()

    if (!session || !session.user) {
        return Response.json({error: "Unauthorized"}, {status: 401})
    }
    const {email, name, image,id, role} = session.user
    return Response.json({email, name, image,id, role}, {status: 200})
}
