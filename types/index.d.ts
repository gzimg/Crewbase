import * as IronSession from "iron-session";
declare module "iron-session" {
	interface IronSessionData {
	  userid: number;
	  verification?: { 
		userid: number;
		verificationCode: string;
		isReset?: boolean;
		expiresAt?: number;
	  }
	}
  }

export type User = {
	userId: number
	username: string
	displayname: string
	thumbnail: string
	isOwner?: boolean
}

declare global {
	namespace NodeJS {
	  interface Global {
		prisma: any;
	  }
	}
  }