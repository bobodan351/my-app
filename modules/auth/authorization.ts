import {auth} from "@/auth";
export const requireUser = async () => {
 const session = await auth()
 if (!session || !session.user){
    throw new AuthorizationError("Unauthorized", 401);

 }
 return session.user;

}
export const requireAdmin = async ()=>{
   const user = await requireUser()
   if (user.role !== "ADMIN"){
     throw new AuthorizationError("Forbidden", 403);
   }
   return user
}
export class AuthorizationError extends Error {
  status: 401 | 403;

  constructor(message: string, status: 401 | 403) {
    super(message);
    this.status = status;
  }
}